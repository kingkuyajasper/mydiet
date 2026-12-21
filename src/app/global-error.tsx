'use client';

export default function GlobalError({reset}:{error:Error & {digest?:string};reset:()=>void}) {
  return <html lang="en"><body style={{margin:0,minHeight:'100svh',background:'#050505',color:'#f5f5f5',fontFamily:'-apple-system,BlinkMacSystemFont,sans-serif'}}>
    <main role="alert" style={{minHeight:'100svh',display:'grid',placeItems:'center',padding:28}}>
      <section style={{width:'min(100%,360px)',textAlign:'center'}}>
        <p style={{color:'#b7f000',letterSpacing:2,fontSize:11}}>SPARTAN / RECOVERY</p>
        <h1 style={{fontSize:30,letterSpacing:-1}}>SPARTAN could not start.</h1>
        <p style={{color:'#aaa',fontSize:14,lineHeight:1.6}}>The app encountered a startup error. Your saved meal data remains in local storage.</p>
        <button onClick={reset} style={{background:'#b7f000',color:'#080808',border:0,borderRadius:12,padding:'14px 22px',fontWeight:700}}>Retry app</button>
      </section>
    </main>
  </body></html>;
}
