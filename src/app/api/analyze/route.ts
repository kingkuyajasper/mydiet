import {NextResponse} from 'next/server';
import {analysisSchema} from '@/lib/schema';
import {assessMealMacroConsistency,calculateTotals} from '@/lib/nutrition-core.mjs';
import {enrichFoodItemsWithUsda} from '@/lib/usda.mjs';

export const runtime='nodejs';
export const maxDuration=60;
const MAX_BYTES=4*1024*1024;
const MODEL=(process.env.OPENAI_MODEL||'gpt-4.1-mini').trim();
const RETRYABLE=new Set([429,500,502,503,504]);
const ANALYSIS_BUDGET_MS=45_000;
const MAX_PROVIDER_ATTEMPT_MS=13_000;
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
 const fence=String.fromCharCode(96).repeat(3);
 let clean=raw.trim();
 if(clean.startsWith(fence)){
  clean=clean.slice(fence.length);
  if(clean.toLowerCase().startsWith('json'))clean=clean.slice(4);
  clean=clean.trim();
  if(clean.endsWith(fence))clean=clean.slice(0,-fence.length).trim();
 }
 return JSON.parse(clean);
}
function retryDelay(attempt:number){return Math.round(700*Math.pow(2,attempt)+Math.random()*300);}
async function requestOpenAI(key:string,mime:string,base64:string,timeoutMs:number){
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
  signal:AbortSignal.timeout(timeoutMs)
 });
}
export async function POST(request:Request){
 try{
  const key=process.env.OPENAI_API_KEY;
  if(!key)return NextResponse.json({error:'Food analysis is not configured. Add OPENAI_API_KEY to the Vercel Production environment and redeploy.'},{status:503});
  const form=await request.formData();
  const image=form.get('image');
  if(!(image instanceof File))return NextResponse.json({error:'Upload a food photo to analyze.'},{status:400});
  if(image.size===0||image.size>MAX_BYTES)return NextResponse.json({error:'Photo must be between 1 byte and 4 MB after compression.'},{status:413});
  const mime=image.type.toLowerCase();
  if(!['image/jpeg','image/png','image/webp'].includes(mime))return NextResponse.json({error:'Use a JPEG, PNG, or WebP photo.'},{status:415});
  const base64=Buffer.from(await image.arrayBuffer()).toString('base64');
  let response:Response|undefined;
  let lastStatus=503;
  const deadline=Date.now()+ANALYSIS_BUDGET_MS;
  for(let attempt=0;attempt<3;attempt++){
   const remaining=deadline-Date.now();
   if(remaining<=1000)break;
   try{
    response=await requestOpenAI(key,mime,base64,Math.min(MAX_PROVIDER_ATTEMPT_MS,remaining-750));
    if(response.ok)break;
    const payload=await response.json().catch(()=>null);
    lastStatus=response.status;
    const lastMessage=payload?.error?.message||'The nutrition model rejected the request.';
    if(!RETRYABLE.has(response.status))return NextResponse.json({error:`OpenAI rejected the request (${response.status}): ${lastMessage}`,retryable:false},{status:502});
   }catch(error){
    lastStatus=504;
    if(error instanceof Error&&error.name!=='TimeoutError'&&error.name!=='AbortError')lastStatus=502;
   }
   if(attempt<2){
    const delay=retryDelay(attempt);
    if(Date.now()+delay+1000>=deadline)break;
    await new Promise(resolve=>setTimeout(resolve,delay));
   }
  }
  if(!response?.ok)return NextResponse.json({error:'OpenAI is temporarily overloaded or unreachable. Automatic retries were attempted within the function time budget. Your photo is still selected; wait briefly and try again.',retryable:true,providerStatus:lastStatus},{status:503,headers:{'Retry-After':'3','Cache-Control':'no-store'}});
  const payload=await response.json().catch(()=>null);
  const raw=payload?.output?.flatMap((item:{content?:Array<{type?:string;text?:string}>})=>item.content||[]).filter((part:{type?:string})=>part.type==='output_text').map((part:{text?:string})=>part.text||'').join('').trim();
  if(!raw)return NextResponse.json({error:'OpenAI returned no analysis. Try a clearer photo.',retryable:true,model:MODEL},{status:502});
  let parsed:unknown;
  try{parsed=parseModelJson(raw);}catch{return NextResponse.json({error:'OpenAI returned malformed nutrition data. Retry the photo.',retryable:true,model:MODEL},{status:502});}
  const checked=analysisSchema.safeParse(parsed);
  if(!checked.success)return NextResponse.json({error:'The nutrition response did not pass validation. Retry with a clearer photo.',details:checked.error.issues.slice(0,4).map(i=>i.message),retryable:true,model:MODEL},{status:502});
  const baseItems=checked.data.items.map((item,index)=>({...item,id:item.id||`food-${index+1}`,source:'ai-estimate' as const}));
  if(!baseItems.length)return NextResponse.json({error:'No clearly identifiable food was found. Try a closer photo with better lighting.',uncertainties:checked.data.uncertainties},{status:422});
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
  return NextResponse.json({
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
  },{headers:{'Cache-Control':'no-store'}});
 }catch(error){
  const message=error instanceof Error?error.message:'Unexpected analysis error.';
  const timedOut=message.toLowerCase().includes('timeout')||(error instanceof Error&&error.name==='AbortError');
  return NextResponse.json({error:timedOut?'Analysis timed out after retrying. Your photo is still selected; try again shortly.':message,retryable:timedOut},{status:timedOut?504:500});
 }
}