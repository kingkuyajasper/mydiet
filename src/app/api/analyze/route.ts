import {NextResponse} from 'next/server';
import {analysisSchema} from '@/lib/schema';
import {calculateTotals} from '@/lib/nutrition-core.mjs';

export const runtime='nodejs';
export const maxDuration=60;
const MAX_BYTES=4*1024*1024;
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
export async function POST(request:Request){
 try{
  const key=process.env.GEMINI_API_KEY;
  if(!key)return NextResponse.json({error:'Food analysis is not configured: GEMINI_API_KEY is empty in Vercel. Add a valid key to the project environment variables, then redeploy.'},{status:503});
  const form=await request.formData();
  const image=form.get('image');
  if(!(image instanceof File))return NextResponse.json({error:'Upload a food photo to analyze.'},{status:400});
  if(image.size===0||image.size>MAX_BYTES)return NextResponse.json({error:'Photo must be between 1 byte and 4 MB after compression.'},{status:413});
  const mime=image.type.toLowerCase();
  if(!['image/jpeg','image/png','image/webp'].includes(mime))return NextResponse.json({error:'Use a JPEG, PNG, or WebP photo.'},{status:415});
  const bytes=Buffer.from(await image.arrayBuffer());
  const model=(process.env.GEMINI_MODEL||'gemini-2.5-flash').trim();
  const endpoint=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const upstream=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{role:'user',parts:[{text:prompt},{inline_data:{mime_type:mime,data:bytes.toString('base64')}}]}],generationConfig:{responseMimeType:'application/json',temperature:0.1,maxOutputTokens:8192}}),signal:AbortSignal.timeout(50000)});
  const payload=await upstream.json().catch(()=>null);
  if(!upstream.ok){
   const message=payload?.error?.message||'The nutrition model rejected the request.';
   return NextResponse.json({error:`Gemini analysis failed (${upstream.status}): ${message}`},{status:upstream.status===429?429:502});
  }
  const raw=payload?.candidates?.[0]?.content?.parts?.map((p:{text?:string})=>p.text||'').join('').trim();
  if(!raw)return NextResponse.json({error:'Gemini returned no analysis. Try a clearer photo.'},{status:502});
  let parsed:unknown;
  try{parsed=parseModelJson(raw);}catch{return NextResponse.json({error:'Gemini returned malformed nutrition data. Retry the photo.'},{status:502});}
  const checked=analysisSchema.safeParse(parsed);
  if(!checked.success)return NextResponse.json({error:'The nutrition response did not pass validation. Retry with a clearer photo.',details:checked.error.issues.slice(0,4).map(i=>i.message)},{status:502});
  const items=checked.data.items.map((item,index)=>({...item,id:item.id||`food-${index+1}`,source:'ai-estimate' as const}));
  if(!items.length)return NextResponse.json({error:'No clearly identifiable food was found. Try a closer photo with better lighting.',uncertainties:checked.data.uncertainties},{status:422});
  const totals=calculateTotals(items);
  return NextResponse.json({...checked.data,items,totals,createdAt:new Date().toISOString()},{headers:{'Cache-Control':'no-store'}});
 }catch(error){
  const message=error instanceof Error?error.message:'Unexpected analysis error.';
  const timedOut=message.toLowerCase().includes('timeout');
  return NextResponse.json({error:timedOut?'Analysis timed out. Try a smaller photo.':message},{status:timedOut?504:500});
 }
}