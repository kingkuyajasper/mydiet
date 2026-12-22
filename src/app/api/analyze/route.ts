import {NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
import {createMemoryRateLimiter,detectImageMime,getRequestClientKey,isDeclaredImageMimeValid} from '@/lib/request-guards.mjs';
import {analysisSchema} from '@/lib/schema';
import {assessMealMacroConsistency,calculateTotals} from '@/lib/nutrition-core.mjs';
import {enrichFoodItemsWithUsda} from '@/lib/usda.mjs';
import {classifyProviderFailure,classifyNetworkFailure} from '@/lib/provider-diagnostics.mjs';

export const runtime='nodejs';
export const maxDuration=60;
const MAX_BYTES=4*1024*1024;
const PROVIDER_ATTEMPTS=2;
const PROVIDER_TIMEOUT_MS=25_000;
const MAX_REQUEST_BYTES=MAX_BYTES+64*1024;
// Per-instance abuse guard only. Durable rate limiting and authentication are still required before public launch.
const rateLimiter=createMemoryRateLimiter({limit:10,windowMs:60_000,maxKeys:2_000});
const MODEL=(process.env.OPENAI_MODEL||'gpt-4.1-mini').trim();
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
function retryDelay(attempt:number){return Math.round(700*Math.pow(2,attempt)+Math.random()*300);}
async function requestOpenAI(key:string,mime:string,base64:string,timeoutMs=PROVIDER_TIMEOUT_MS){
 return fetch('https://api.openai.com/v1/responses',{
  method:'POST',
  headers:{'Content-Type':'application/json','Authorization':`Bearer ${key}`},
  body:JSON.stringify({
   model:MODEL,
   input:[{role:'user',content:[
    {type:'input_text',text:prompt},
    {type:'input_image',image_url:`data:${mime};base64,${base64}`,detail:'high'}
   ]}],
   text:{format:{type:'json_object'}},
   temperature:0.1,
   max_output_tokens:5000
  }),
  signal:AbortSignal.timeout(Math.max(1,Math.min(PROVIDER_TIMEOUT_MS,timeoutMs)))
 });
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
  const key=process.env.OPENAI_API_KEY;
  if(!key)return json({error:'Food analysis is not configured. Add OPENAI_API_KEY to the Vercel Production environment and redeploy.',retryable:false,requestId},503);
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
  const base64=Buffer.from(bytes).toString('base64');
  let response:Response|undefined;
  let lastFailure:{category:string;retryable:boolean;providerStatus?:number;providerCode?:string|null;providerType?:string|null;providerRequestId?:string|null;network?:ReturnType<typeof classifyNetworkFailure>}|undefined;
  for(let attempt=0;attempt<PROVIDER_ATTEMPTS;attempt++){
   const startedAt=Date.now();
   try{
    response=await requestOpenAI(key,mime,base64,PROVIDER_TIMEOUT_MS);
    if(response.ok){
     console.info(JSON.stringify({event:'meal_analysis_provider_response',requestId,attempt:attempt+1,status:response.status,durationMs:Date.now()-startedAt,model:MODEL}));
     break;
    }
    const providerBody=await response.json().catch(()=>null);
    const failure=classifyProviderFailure(response.status,providerBody);
    lastFailure={...failure,providerStatus:response.status};
    console.error(JSON.stringify({event:'meal_analysis_provider_rejected',requestId,attempt:attempt+1,durationMs:Date.now()-startedAt,model:MODEL,...failure,providerStatus:response.status}));
    response=undefined;
    if(!failure.retryable)break;
   }catch(error){
    const network=classifyNetworkFailure(error);
    lastFailure={category:network.category,retryable:network.retryable,network};
    console.error(JSON.stringify({event:'meal_analysis_provider_network_error',requestId,attempt:attempt+1,durationMs:Date.now()-startedAt,model:MODEL,...network}));
    response=undefined;
   }
   if(attempt<PROVIDER_ATTEMPTS-1&&lastFailure?.retryable)await new Promise(resolve=>setTimeout(resolve,retryDelay(attempt)));
   else break;
  }
  if(!response?.ok){
   const failure=lastFailure||{category:'unknown_provider_failure',retryable:false};
   const status=failure.category==='quota_exhausted'?503:failure.category==='rate_limited'?429:failure.category==='provider_timeout'?504:failure.category==='authentication_failed'||failure.category==='permission_denied'?502:failure.category==='model_unavailable'||failure.category==='invalid_provider_request'?502:503;
   const userMessage=failure.category==='quota_exhausted'?'OpenAI API quota or billing limit reached. Check the API project billing and usage.':failure.category==='rate_limited'?'OpenAI rate limit reached. Wait before retrying.':failure.category==='authentication_failed'?'OpenAI rejected the server API key. Verify OPENAI_API_KEY in Vercel > Settings > Environment Variables for Production.':failure.category==='permission_denied'?'The OpenAI project does not have permission to use this model or endpoint.':failure.category==='model_unavailable'?'The configured OpenAI model is unavailable to this API project.':'The analysis provider could not complete the request. Check the diagnostic request ID in server logs.';
   return json({error:userMessage,category:failure.category,retryable:failure.retryable,providerStatus:failure.providerStatus,requestId},status,failure.retryable?{'Retry-After':'3'}:{});
  }
  const payload=await response.json().catch(error=>{console.error(JSON.stringify({event:'meal_analysis_invalid_provider_json',requestId,errorName:error instanceof Error?error.name:'UnknownError'}));return null;});
  const raw=payload?.output?.flatMap((item:{content?:Array<{type?:string;text?:string}>})=>item.content||[]).filter((part:{type?:string})=>part.type==='output_text').map((part:{text?:string})=>part.text||'').join('').trim();
  if(!raw){console.error(JSON.stringify({event:'meal_analysis_empty_output',requestId,model:MODEL,providerResponseId:payload?.id||null,providerStatus:payload?.status||null}));return json({error:'OpenAI returned no analysis. Try again shortly.',category:'empty_model_output',retryable:true,requestId},502);}
  let parsed:unknown;
  try{parsed=parseModelJson(raw);}catch(error){console.error(JSON.stringify({event:'meal_analysis_json_parse_failed',requestId,model:MODEL,errorName:error instanceof Error?error.name:'UnknownError'}));return json({error:'OpenAI returned malformed nutrition data. Retry the photo.',category:'invalid_model_json',retryable:true,requestId},502);}
  const checked=analysisSchema.safeParse(parsed);
  if(!checked.success){console.error(JSON.stringify({event:'meal_analysis_schema_validation_failed',requestId,model:MODEL,issues:checked.error.issues.slice(0,6).map(i=>({path:i.path.join('.'),code:i.code}))}));return json({error:'The nutrition response did not pass validation. Retry with a clearer photo.',category:'schema_validation_failed',retryable:true,requestId},502);}
  const baseItems=checked.data.items.map((item,index)=>({...item,id:item.id||`food-${index+1}`,source:'ai-estimate' as const}));
  if(!baseItems.length)return json({error:'No clearly identifiable food was found. Try a closer photo with better lighting.',uncertainties:checked.data.uncertainties},422);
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
  return json({
    ...checked.data,
    items,
    totals,
    nutritionValidation,
    nutritionReference:{provider:'USDA FoodData Central',status:referenceResult.status,matchedCount:referenceResult.matchedCount,skippedCount:referenceResult.skippedCount},
    uncertainties:[...checked.data.uncertainties,...referenceWarnings,...nutritionWarnings].slice(0,24),
    nutritionBasis:referenceResult.matchedCount>0
      ? 'USDA FoodData Central normalized '+referenceResult.matchedCount+' food item(s). Unmatched foods remain AI estimates; all portion weights remain visual estimates.'
      : referenceResult.status==='not-configured'
        ? 'AI visual estimate; USDA FoodData Central is not configured.'
        : referenceResult.status==='unavailable'
          ? 'USDA FoodData Central was unavailable; AI visual estimates were retained.'
          : 'AI visual estimate; no sufficiently confident USDA reference match was found.',
    createdAt:new Date().toISOString(),
    model:MODEL
  },200);
 }catch(error){
  const timedOut=error instanceof Error&&(error.name==='TimeoutError'||error.name==='AbortError');
  const errorType=error instanceof Error?error.name:'UnknownError';
  console.warn(JSON.stringify({event:'meal_analysis_request_failed',requestId,errorType,timedOut}));
  return json({
   error:timedOut?'Analysis timed out after retrying. Your photo is still selected; try again shortly.':'The analysis service encountered an unexpected error. Your photo was not saved; retry the request.',
   retryable:true,
   requestId
  },timedOut?504:500);
 }
}