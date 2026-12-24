import {NextResponse} from 'next/server';
import {probeProvider} from '@/lib/ai-providers.mjs';

export const runtime='nodejs';
export const maxDuration=15;

export async function GET(){
 const openaiKey=(process.env.OPENAI_API_KEY||'').trim();
 const geminiKey=(process.env.GEMINI_API_KEY||'').trim();
 const openaiModel=(process.env.OPENAI_MODEL||'gpt-4.1-mini').trim();
 const geminiModel=(process.env.GEMINI_MODEL||'gemini-3.8-flash').trim();
 const primaryProvider=(process.env.AI_PRIMARY_PROVIDER||'openai').trim().toLowerCase()==='gemini'?'gemini':'openai';

 const [openai,gemini]=await Promise.all([
  probeProvider({provider:'openai',apiKey:openaiKey,model:openaiModel,timeoutMs:12_000}),
  probeProvider({provider:'gemini',apiKey:geminiKey,model:geminiModel,timeoutMs:12_000})
 ]);
 for(const probe of [openai,gemini]){
  const event={
   event:probe.available?'ai_provider_health_probe_succeeded':'ai_provider_health_probe_failed',
   provider:probe.provider,
   model:probe.model,
   status:probe.status,
   category:probe.category,
   providerCode:probe.providerCode,
   providerParam:probe.providerParam,
   providerMessageCategory:probe.providerMessageCategory,
   providerRequestId:probe.providerRequestId,
   durationMs:probe.durationMs
  };
  if(probe.available)console.info(JSON.stringify(event));
  else console.warn(JSON.stringify(event));
 }

 const analysisAvailable=openai.available||gemini.available;
 const providersByName={openai,gemini};
 const activeProvider=providersByName[primaryProvider].available
  ?primaryProvider
  :providersByName[primaryProvider==='openai'?'gemini':'openai'].available
   ?(primaryProvider==='openai'?'gemini':'openai')
   :null;
 const primaryStatus=providersByName[primaryProvider];

 return NextResponse.json({
  aiConfigured:Boolean(openaiKey||geminiKey),
  analysisAvailable,
  // Backwards-compatible readiness fields now follow the configured primary provider.
  modelAvailable:primaryStatus.available,
  model:primaryStatus.model,
  primaryProvider,
  activeProvider,
  providers:{
   openai:{
    configured:openai.configured,
    model:openai.model,
    available:openai.available,
    category:openai.category,
    providerCode:openai.providerCode,
    providerParam:openai.providerParam,
    status:openai.status,
    durationMs:openai.durationMs
   },
   gemini:{
    configured:gemini.configured,
    model:gemini.model,
    available:gemini.available,
    category:gemini.category,
    providerCode:gemini.providerCode,
    providerParam:gemini.providerParam,
    status:gemini.status,
    durationMs:gemini.durationMs
   }
  },
  nutritionReferenceConfigured:Boolean(process.env.USDA_API_KEY),
  checkedAt:new Date().toISOString()
 },{headers:{'Cache-Control':'no-store'}});
}
