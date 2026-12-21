'use client';

import {useEffect} from 'react';

export default function AppError({error,reset}:{error:Error & {digest?:string};reset:()=>void}) {
  useEffect(()=>{console.error('SPARTAN route error',error)},[error]);
  return <main role="alert" style={{minHeight:'100svh',background:'#050505',color:'#f5f5f5',display:'grid',placeItems:'center',padding:'28px',fontFamily:'-apple-system,BlinkMacSystemFont,sans-serif'}}>
    <section style={{width:'min(100%,360px)',textAlign:'center'}}>
      <p style={{color:'#b7f000',letterSpacing:2,fontSize:11}}>SPARTAN / RECOVERY</p>
      <h1 style={{fontSize:30,letterSpacing:-1}}>The screen hit an error.</h1>
      <p style={{color:'#aaa',fontSize:14,lineHeight:1.6}}>Your saved meal data has not been deleted. Retry the screen, or reload the app.</p>
      <button onClick={reset} style={{background:'#b7f000',color:'#080808',border:0,borderRadius:12,padding:'14px 22px',fontWeight:700}}>Try again</button>
    </section>
  </main>;
}
