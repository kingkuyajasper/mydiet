import {NextResponse} from 'next/server';

export const runtime='nodejs';
export async function GET(){
 const key=process.env.GEMINI_API_KEY;
 const model=(process.env.GEMINI_MODEL||'gemini-2.5-flash').trim();
 if(!key)return NextResponse.json({aiConfigured:false,model,modelAvailable:false,reason:'missing-key'},{headers:{'Cache-Control':'no-store'}});
 try{
  const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}?key=${encodeURIComponent(key)}`,{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!response.ok)return NextResponse.json({aiConfigured:true,model,modelAvailable:false,reason:response.status===401||response.status===403?'invalid-key':response.status===404?'model-not-found':'provider-unavailable'},{headers:{'Cache-Control':'no-store'}});
  const data=await response.json();
  const methods:Array<string>=Array.isArray(data.supportedGenerationMethods)?data.supportedGenerationMethods:[];
  const modelAvailable=methods.includes('generateContent');
  return NextResponse.json({aiConfigured:true,model,modelAvailable,reason:modelAvailable?null:'generation-not-supported'},{headers:{'Cache-Control':'no-store'}});
 }catch{
  return NextResponse.json({aiConfigured:true,model,modelAvailable:false,reason:'provider-unreachable'},{headers:{'Cache-Control':'no-store'}});
 }
}