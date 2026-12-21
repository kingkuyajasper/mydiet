import {NextResponse} from 'next/server';
import {analysisSchema} from '@/lib/schema';
import {calculateTotals} from '@/lib/nutrition-core.mjs';

export const runtime='nodejs';
export const maxDuration=60;
const MAX_BYTES=4*1024*1024;
const FALLBACK_MODELS=['gemini-3.5-flash-lite','gemini-3.5-flash'];
const RETRYABLE=new Set([429,500,502,503,504]);
const prompt=`You are a careful food-composition estimation system. Analyze only foods visibly supported by the photograph.

Return one JSON object matching this exact shape:
{"mealName":"short descriptive name","items":[{"id":"short unique string","name":"specific visible food","category":"protein|vegetable|fruit|grain|dairy|fat|other","estimatedWeightGrams":number,"estimatedServing":"plain-language estimate","cookingMethod":"method or null","nutrition":{"calories":number,"proteinGrams":number,"carbohydrateGrams":number,"fatGrams":number},"foodConfidence":number,"portionConfidence":number,"assumptions":["brief explicit assumption"],"boundingBox":null}],"assumptions":["overall assumptions"],"uncertainties":["specific uncertainty"],"nutritionBasis":"brief basis for estimates"}

Rules:
- Identify only distinct, visibly supported edible items. Never invent ingredients, sauces, oils, toppings, drinks, or hidden components.
- Estimate edible weight from visible scale and typical serving references. A photograph cannot establish exact weight. Use a rounded estimate and state portion uncertainty.
- Nutrition values correspond to the estimated weight for that item, not per 100 g unless the estimate is 100 g.
- Estimate calories and macros consistently using standard food-composition values. Calories should be reasonably consistent with 4 kcal/g protein, 4 kcal/g carbohydrate, and 9 kcal/g fat; explain material differences when fiber or food-specific factors matter.
- Distinguish cooked vs raw only when visually supportable. State assumptions when uncertain.
- Avoid false precision: calories to nearest 5 or 10; macros to nearest 0.5 g; weights rounded sensibly.
- Use lower confidence and explicit uncertainties when ingredients, preparation, scale, or portions are obscured.
- If no food is clearly visible, return items: [] and explain why in uncertainties.
- Return valid JSON only, no markdown fences or commentary.`;

function parseModelJson(raw:string){
 const clean=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
 return JSON.parse(clean);
}
function delay(ms:number){return new Promise(resolve=>setTimeout(resolve,ms));}
function retryDelay(response:Response){
 const header=response.headers.get('retry-after');
 if(!header)return 1200;
 const seconds=Number(header);
 if(Number.isFinite(seconds))return Math.min(2000,Math.max(500,seconds*1000));
 const date=Date.parse(header);
 return Number.isFinite(date)?Math.min(2000,Math.max(500,date-Date.now())):1200;
}
async function requestGemini(key:string,model:string,mime:string,base64:string){
 const endpoint=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
 return fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{role:'user',parts:[{text:prompt},{inline_data:{mime_type:mime,data:base64}}]}],generationConfig:{responseMimeType:'application/json',temperature:0.1,maxOutputTokens:8192}}),signal:AbortSignal.timeout(12000)});
}
export async function POST(request:Request){
 try{
  const key=process.env.GEMINI_API_KEY;
  if(!key)return NextResponse.json({error:'Food analysis is not configured. Add GEMINI_API_KEY to the Vercel project environment and redeploy.'},{status:503});
  const form=await request.formData();
  const image=form.get('image');
  if(!(image instanceof File))return NextResponse.json({error:'Upload a food photo to analyze.'},{status:400});
  if(image.size===0||image.size>MAX_BYTES)return NextResponse.json({error:'Photo must be between 1 byte and 4 MB after compression.'},{status:413});
  const mime=image.type.toLowerCase();
  if(!['image/jpeg','image/png','image/webp'].includes(mime))return NextResponse.json({error:'Use a JPEG, PNG, or WebP photo.'},{status:415});
  const bytes=Buffer.from(await image.arrayBuffer());
  const configured=(process.env.GEMINI_MODEL||'gemini-3.5-flash-lite').trim();
  const models=[...new Set([configured,...FALLBACK_MODELS])].filter(model=>!['gemini-2.5-flash','gemini-2.5-flash-lite'].includes(model));
  const base64=bytes.toString('base64');
  let lastStatus=503;
  let lastMessage='Gemini is temporarily busy. Please try again shortly.';
  let response:Response|undefined;
  let usedModel='';
  const attempts:string[]=[];
  for(let i=0;i<models.length;i++){
   const model=models[i];
   attempts.push(model);
   try{
    response=await requestGemini(key,model,mime,base64);
    if(response.ok){usedModel=model;break;}
    const payload=await response.json().catch(()=>null);
    lastStatus=response.status;
    lastMessage=payload?.error?.message||'The nutrition model rejected the request.';
    if(response.status===404&&i===0){
     // A stale configured model ID should not prevent trying the known fallback models.
     continue;
    }
    if(!RETRYABLE.has(response.status)){
     return NextResponse.json({error:`Gemini rejected the request (${response.status}): ${lastMessage}`,retryable:false},{status:502});
    }
    if(i===0&&[429,500,502,503,504].includes(response.status)){
     await delay(retryDelay(response));
     const retry=await requestGemini(key,model,mime,base64);
     if(retry.ok){response=retry;usedModel=model;break;}
     const retryPayload=await retry.json().catch(()=>null);
     lastStatus=retry.status;
     lastMessage=retryPayload?.error?.message||lastMessage;
    }
   }catch(error){
    lastStatus=504;
    lastMessage=error instanceof Error&&error.name==='TimeoutError'?'The model request timed out.':'The Gemini service could not be reached.';
   }
  }
  if(!response?.ok||!usedModel){
   const overloaded=RETRYABLE.has(lastStatus);
   return NextResponse.json({
    error:overloaded?'Gemini is temporarily overloaded. Automatic retries and backup models were attempted. Your photo is still selected; wait a moment and tap Analyze meal again.':lastMessage,
    retryable:overloaded,providerStatus:lastStatus,modelsAttempted:attempts
   },{status:overloaded?503:502,headers:{'Retry-After':'3','Cache-Control':'no-store'}});
  }
  const payload=await response.json().catch(()=>null);
  const raw=payload?.candidates?.[0]?.content?.parts?.map((p:{text?:string})=>p.text||'').join('').trim();
  if(!raw)return NextResponse.json({error:'Gemini returned no analysis. Try a clearer photo.',retryable:true,model:usedModel},{status:502});
  let parsed:unknown;
  try{parsed=parseModelJson(raw);}catch{return NextResponse.json({error:'Gemini returned malformed nutrition data. Retry the photo.',retryable:true,model:usedModel},{status:502});}
  const checked=analysisSchema.safeParse(parsed);
  if(!checked.success)return NextResponse.json({error:'The nutrition response did not pass validation. Retry with a clearer photo.',details:checked.error.issues.slice(0,4).map(i=>i.message),retryable:true,model:usedModel},{status:502});
  const items=checked.data.items.map((item,index)=>({...item,id:item.id||`food-${index+1}`,source:'ai-estimate' as const}));
  if(!items.length)return NextResponse.json({error:'No clearly identifiable food was found. Try a closer photo with better lighting.',uncertainties:checked.data.uncertainties},{status:422});
  const totals=calculateTotals(items);
  return NextResponse.json({...checked.data,items,totals,createdAt:new Date().toISOString(),model:usedModel},{headers:{'Cache-Control':'no-store'}});
 }catch(error){
  const message=error instanceof Error?error.message:'Unexpected analysis error.';
  const timedOut=message.toLowerCase().includes('timeout');
  return NextResponse.json({error:timedOut?'Analysis timed out after retrying. Your photo is still selected; try again shortly.':message,retryable:timedOut},{status:timedOut?504:500});
 }
}