import {NextResponse} from 'next/server';
import {probeProvider} from '@/lib/ai-providers.mjs';

export const runtime='nodejs';
export const maxDuration=15;

export async function GET(){
 const openaiKey=(process.env.OPENAI_API_KEY||'').trim();
 const geminiKey=(process.env.GEMINI_API_KEY||'').trim();
 const openaiModel=(process.env.OPENAI_MODEL||'gpt-4.1-mini').trim();
 const geminiModel=(process.env.GEMINI_MODEL||'gemini-3.8-flash').trim();

 const [openai,gemini]=await Promise.all([
  probeProvider({provider:'openai',apiKey:openaiKey,model:openaiModel,timeoutMs:7000}),
  probeProvider({provider:'gemini',apiKey:geminiKey,model:geminiModel,timeoutMs:7000})
 ]);
 const analysisAvailable=openai.available||gemini.available;
 const activeProvider=openai.available?'openai':gemini.available?'gemini':null;

 return NextResponse.json({
  aiConfigured:Boolean(openaiKey||geminiKey),
  analysisAvailable,
  // Backwards-compatible fields: modelAvailable refers to the primary OpenAI model only.
  modelAvailable:openai.available,
  model:openai.model,
  activeProvider,
  providers:{
   openai:{
    configured:openai.configured,
    model:openai.model,
    available:openai.available,
    category:openai.category,
    status:openai.status,
    durationMs:openai.durationMs
   },
   gemini:{
    configured:gemini.configured,
    model:gemini.model,
    available:gemini.available,
    category:gemini.category,
    status:gemini.status,
    durationMs:gemini.durationMs
   }
  },
  nutritionReferenceConfigured:Boolean(process.env.USDA_API_KEY),
  checkedAt:new Date().toISOString()
 },{headers:{'Cache-Control':'no-store'}});
}
