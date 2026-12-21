import {NextResponse} from 'next/server';

export const runtime='nodejs';
export async function GET(){
 const nutritionReferenceConfigured=Boolean(process.env.USDA_API_KEY);
 const key=process.env.OPENAI_API_KEY;
 const model=(process.env.OPENAI_MODEL||'gpt-4.1-mini').trim();
 if(!key)return NextResponse.json({aiConfigured:false,model,modelAvailable:false,nutritionReferenceConfigured,reason:'missing-key'},{headers:{'Cache-Control':'no-store'}});
 try{
  const response=await fetch(`https://api.openai.com/v1/models/${encodeURIComponent(model)}`,{headers:{Authorization:`Bearer ${key}`},cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!response.ok)return NextResponse.json({aiConfigured:true,model,modelAvailable:false,nutritionReferenceConfigured,reason:response.status===401||response.status===403?'invalid-key':response.status===404?'model-not-found':'provider-unavailable'},{headers:{'Cache-Control':'no-store'}});
  const data=await response.json();
  return NextResponse.json({aiConfigured:true,model,modelAvailable:Boolean(data?.id),nutritionReferenceConfigured},{headers:{'Cache-Control':'no-store'}});
 }catch{
  return NextResponse.json({aiConfigured:true,model,modelAvailable:false,nutritionReferenceConfigured,reason:'provider-unreachable'},{headers:{'Cache-Control':'no-store'}});
 }
}