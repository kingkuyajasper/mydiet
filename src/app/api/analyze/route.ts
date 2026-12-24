import {NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
import {createMemoryRateLimiter,detectImageMime,getRequestClientKey,isDeclaredImageMimeValid} from '@/lib/request-guards.mjs';
import {analysisSchema} from '@/lib/schema';
import {assessMealMacroConsistency,calculateTotals} from '@/lib/nutrition-core.mjs';
import {enrichFoodItemsWithUsda} from '@/lib/usda.mjs';
import {runProviderSequence} from '@/lib/ai-providers.mjs';

export const runtime='nodejs';
export const maxDuration=60;
const MAX_BYTES=4*1024*1024;
const MAX_REQUEST_BYTES=MAX_BYTES+64*1024;
// Per-instance abuse guard only. Durable rate limiting and authentication are still required before public launch.
const rateLimiter=createMemoryRateLimiter({limit:10,windowMs:60_000,maxKeys:2_000});
const OPENAI_MODEL=(process.env.OPENAI_MODEL||'gpt-4.1-mini').trim();
const GEMINI_MODEL=(process.env.GEMINI_MODEL||'gemini-3.8-flash').trim();
const PRIMARY_PROVIDER=(process.env.AI_PRIMARY_PROVIDER||'openai').trim().toLowerCase()==='gemini'?'gemini':'openai';
const PROVIDER_TIMEOUT_MS=12_000;
const PROVIDER_ATTEMPTS=2;
const prompt=`You are a careful food-composition estimation system. Analyze only foods visibly supported by the photograph.

Return one JSON object matching this exact shape:
{"mealName":"short descriptive name","items":[{"id":"short unique string","name":"specific visible food","category":"protein|vegetable|fruit|grain|dairy|fat|other","estimatedWeightGrams":number,"estimatedServing":"plain-language estimate","cookingMethod":"method or null","nutrition":{"calories":number,"proteinGrams":number,"carbohydrateGrams":number,"fatGrams":number},"foodConfidence":number,"portionConfidence":number,"assumptions":["brief explicit assumption"],"boundingBox":{"x":0.1,"y":0.1,"width":0.2,"height":0.2}}],"assumptions":["overall assumptions"],"uncertainties":["specific uncertainty"],"nutritionBasis":"brief basis for estimates"}

Rules:
- Identify only distinct, visibly supported edible items. Never invent ingredients, sauces, oils, toppings, drinks, or hidden components.
- A photograph cannot establish exact weight. Estimate a rounded edible weight from visible scale and typical serving references; state portion uncertainty.
- Nutrition values correspond to the estimated weight for each item, not per 100 g unless the estimate is 100 g.
- Keep calories and macros reasonably consistent with 4 kcal/g protein, 4 kcal/g carbohydrate, and 9 kcal/g fat. Explain material differences when fiber or food-specific factors matter.
- boundingBox is normalized to the original image: x/y are the top-left point; width/height are the region size, each from 0 to 1. Return a box only when the food boundary is clearly visible and location is reliable. Otherwise return null. Never invent or guess annotation coordinates.
- Distinguish cooked vs raw only when visually supportable. State assumptions when uncertain.
- Avoid false precision: calories to nearest 5 or 10; macros to nearest 0.5 g; weights rounded sensibly.
- Use lower confidence and explicit uncertainties when ingredients, preparation, scale, or portions are obscured.
- If no food is clearly visible, return items: [] and explain why in uncertainties.
- Return valid JSON only, no markdown fences or commentary.`;

function parseModelJson(raw:string){
 const clean=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
 return JSON.parse(clean);
}

function validateAnalysisOutput(raw:string){
 try{
  const parsed=parseModelJson(raw);
  const checked=analysisSchema.safeParse(parsed);
  return checked.success?{success:true as const,value:checked.data}:{success:false as const};
 }catch{
  return {success:false as const};
 }
}

export async function POST(request:Request){
 const requestId=randomUUID();
 const json=(body:unknown,status=200,headers:Record<string,string>={})=>{
  const response=NextResponse.json(body,{status,headers:{'Cache-Control':'no-store',...headers}});
  response.headers.set('x-request-id',requestId);
  return response;
 };
 try{
  const limit=rateLimiter.consume(getRequestClientKey(request));
  if(!limit.allowed)return json(
   {error:'Too many analysis requests. Wait briefly before trying again.',retryable:true,requestId},
   429,
   {'Retry-After':String(limit.retryAfterSeconds),'X-RateLimit-Limit':'10','X-RateLimit-Remaining':'0'}
  );
  const contentLength=Number(request.headers.get('content-length'));
  if(Number.isFinite(contentLength)&&contentLength>MAX_REQUEST_BYTES){
   return json({error:'Photo upload is too large. Choose a smaller image.',retryable:false,requestId},413);
  }
  let form:FormData;
  try{form=await request.formData();}
  catch{return json({error:'The photo upload could not be read. Choose a JPEG, PNG, or WebP image.',retryable:false,requestId},400);}
  const image=form.get('image');
  if(!(image instanceof File))return json({error:'Upload a food photo to analyze.',retryable:false,requestId},400);
  if(image.size===0||image.size>MAX_BYTES)return json({error:'Photo must be between 1 byte and 4 MB after compression.',retryable:false,requestId},413);
  const mime=image.type.toLowerCase();
  const bytes=new Uint8Array(await image.arrayBuffer());
  const detectedMime=detectImageMime(bytes);
  if(!['image/jpeg','image/png','image/webp'].includes(mime)||!isDeclaredImageMimeValid(mime,bytes)||detectedMime!==mime){
   return json({error:'The selected file does not match a supported JPEG, PNG, or WebP image.',retryable:false,requestId},415);
  }
  const providerConfigs={
   openai:{provider:'openai' as const,apiKey:(process.env.OPENAI_API_KEY||'').trim(),model:OPENAI_MODEL},
   gemini:{provider:'gemini' as const,apiKey:(process.env.GEMINI_API_KEY||'').trim(),model:GEMINI_MODEL}
  };
  const configuredProviders=PRIMARY_PROVIDER==='gemini'
   ?[providerConfigs.gemini,providerConfigs.openai]
   :[providerConfigs.openai,providerConfigs.gemini];
  if(!configuredProviders.some(provider=>Boolean(provider.apiKey))){
   return json({
    error:'Food analysis is not configured. Configure OPENAI_API_KEY or GEMINI_API_KEY in the server deployment environment and redeploy.',
    retryable:false,
    requestId,
    providers:configuredProviders.map(provider=>({provider:provider.provider,category:'missing_credentials'}))
   },503);
  }
  const base64=Buffer.from(bytes).toString('base64');
  const providerResult=await runProviderSequence({
   providers:configuredProviders,
   prompt,
   mimeType:mime,
   imageBase64:base64,
   requestId,
   timeoutMs:PROVIDER_TIMEOUT_MS,
   attempts:PROVIDER_ATTEMPTS,
   maxTotalDurationMs:50_000,
   validateOutput:validateAnalysisOutput,
   onEvent:event=>{
    const line=JSON.stringify(event);
    if(event.event==='ai_provider_success')console.info(line);
    else console.warn(line);
   }
  });
  if(!providerResult.ok){
   const retryable=providerResult.failures.some(failure=>failure.retryable);
   const hasConfiguredProvider=configuredProviders.some(provider=>Boolean(provider.apiKey));
   const status=retryable?503:hasConfiguredProvider?502:503;
   const publicFailures=providerResult.failures.map(({provider,model,status,providerRequestId,providerCode,providerParam,providerMessageCategory,category,attempt,durationMs})=>({
    provider,model,status,providerRequestId,providerCode,providerParam,providerMessageCategory,category,attempt,durationMs
   }));
   console.error(JSON.stringify({
    event:'meal_analysis_all_providers_failed',
    requestId,
    failures:publicFailures
   }));
   return json({
    error:hasConfiguredProvider
     ?'All configured food-analysis providers failed. Your photo is still selected; retry shortly.'
     :'Food analysis is not configured. Configure at least one provider API key in the server deployment environment.',
    retryable,
    requestId,
    providers:publicFailures
   },status,retryable?{'Retry-After':'3'}:{});
  }
  const checkedData=providerResult.data as ReturnType<typeof analysisSchema.parse>;
  const baseItems=checkedData.items.map((item,index)=>({...item,id:item.id||`food-${index+1}`,source:'ai-estimate' as const}));
  if(!baseItems.length)return json({
   error:'No clearly identifiable food was found. Try a closer photo with better lighting.',
   uncertainties:checkedData.uncertainties,
   provider:providerResult.provider,
   model:providerResult.model,
   requestId
  },422);
  const referenceResult=await enrichFoodItemsWithUsda(baseItems,process.env.USDA_API_KEY);
  const items=referenceResult.items;
  const totals=calculateTotals(items);
  const nutritionValidation=assessMealMacroConsistency(items);
  const referenceWarnings=referenceResult.status==='not-configured'?[]:items
   .filter(item=>item.source==='ai-estimate')
   .map(item=>item.name+': no sufficiently confident USDA reference match; AI estimate retained.');
  const nutritionWarnings=nutritionValidation.items
   .filter(item=>item.status==='review')
   .map(item=>item.name+': reported calories differ from the 4/4/9 macro cross-check by '+Math.abs(item.differenceKcal)+' kcal. Values were retained without automatic correction.');
  if(nutritionValidation.total.status==='review'){
   nutritionWarnings.push('Meal total: reported calories differ from the 4/4/9 macro cross-check by '+Math.abs(nutritionValidation.total.differenceKcal)+' kcal. Values were retained without automatic correction.');
  }
  console.info(JSON.stringify({
   event:'meal_analysis_completed',
   requestId,
   provider:providerResult.provider,
   model:providerResult.model,
   failoverCount:providerResult.failures.filter(failure=>failure.category!=='missing_credentials').length,
   itemCount:items.length
  }));
  return json({
   ...checkedData,
   items,
   totals,
   nutritionValidation,
   nutritionReference:{provider:'USDA FoodData Central',status:referenceResult.status,matchedCount:referenceResult.matchedCount,skippedCount:referenceResult.skippedCount},
   uncertainties:[...checkedData.uncertainties,...referenceWarnings,...nutritionWarnings].slice(0,24),
   nutritionBasis:referenceResult.matchedCount>0
    ? 'USDA FoodData Central normalized '+referenceResult.matchedCount+' food item(s). Unmatched foods remain AI estimates; all portion weights remain visual estimates.'
    : referenceResult.status==='not-configured'
     ? 'AI visual estimate; USDA FoodData Central is not configured.'
     : referenceResult.status==='unavailable'
      ? 'USDA FoodData Central was unavailable; AI visual estimates were retained.'
      : 'AI visual estimate; no sufficiently confident USDA reference match was found.',
   createdAt:new Date().toISOString(),
   model:providerResult.model,
   provider:providerResult.provider,
   requestId
  },200);
 }catch(error){
  const timedOut=error instanceof Error&&(error.name==='TimeoutError'||error.name==='AbortError');
  const errorType=error instanceof Error?error.name:'UnknownError';
  console.error(JSON.stringify({event:'meal_analysis_request_failed',requestId,errorType,timedOut}));
  return json({
   error:timedOut?'Analysis timed out. Your photo is still selected; try again shortly.':'The analysis service encountered an unexpected error. Your photo was not saved; retry the request.',
   retryable:true,
   requestId
  },timedOut?504:500);
 }
}
