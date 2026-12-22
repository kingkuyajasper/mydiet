'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {ChangeEvent} from 'react';
import CameraCapture from './CameraCapture';
import FoodAnnotationOverlay from './FoodAnnotationOverlay';
import {isValidAnalysisResponse} from '../lib/analysis-contract.mjs';
import {assessMealMacroConsistency,calculateTotals,scaleNutrition} from '../lib/nutrition-core.mjs';

import type {MealAnalysis,Nutrition,SavedMeal} from '../lib/types';

type Tab='today'|'scan'|'results'|'history'|'profile';
const empty={calories:0,proteinGrams:0,carbohydrateGrams:0,fatGrams:0};
const fmt=(n:number)=>Math.round(n).toLocaleString();
const dec=(n:number)=>n.toFixed(1).replace(/\.0$/,'');
function Icon({kind}:{kind:string}){const paths:Record<string,string>={home:'M3 10 12 3l9 7M5 9v12h14V9M9 21v-6h6',scan:'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 12h8M12 8v8',history:'M3 12a9 9 0 1 0 2.6-6.4L3 8m0-5v5h5',profile:'M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8'};return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[kind]||paths.scan}/></svg>}
function Macro({label,value}:{label:string;value:number}){return <div className="macro"><span>{label}</span><strong>{dec(value)}<small> g</small></strong></div>}
function MealCard({meal}:{meal:SavedMeal}){return <article className="meal-card">{meal.photo?<img src={meal.photo} alt="" loading="lazy" decoding="async"/>:<div className="meal-placeholder"><Icon kind="scan"/></div>}<div className="meal-info"><span>{new Date(meal.createdAt).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</span><strong>{meal.mealName}</strong><small>{meal.items.length} foods · {fmt(meal.totals.calories)} kcal</small></div><b>↗</b></article>}
function Nav({active,kind,label,onClick}:{active:boolean;kind:string;label:string;onClick:()=>void}){return <button className={'nav-button'+(active?' active':'')} onClick={onClick}><Icon kind={kind}/><span>{label}</span></button>}
function readUrl(blob:Blob){return new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(typeof reader.result==='string'?reader.result:'');reader.onerror=()=>reject(new Error('Photo could not be read.'));reader.readAsDataURL(blob);});}
async function preparePhoto(file:File):Promise<File>{
 if(!file.type.startsWith('image/'))throw new Error('Choose an image file.');
 if(file.size>12*1024*1024)throw new Error('Maximum photo size is 12 MB.');
 try{const bitmap=await createImageBitmap(file);const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*ratio);canvas.height=Math.round(bitmap.height*ratio);const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Photo conversion is unavailable.');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Photo conversion failed.')),'image/jpeg',.84));return new File([blob],'meal-photo.jpg',{type:'image/jpeg'});}catch(e){if(file.type==='image/heic'||file.type==='image/heif')throw new Error('This HEIC photo could not be converted. Choose a JPEG or PNG photo.');if(file.size>4*1024*1024)throw new Error('Photo could not be compressed below the upload limit. Choose a smaller image.');return file;}
}
export default function Home(){
 const [tab,setTab]=useState<Tab>('scan'),[meals,setMeals]=useState<SavedMeal[]>([]),[file,setFile]=useState<File|null>(null),[photo,setPhoto]=useState(''),[analysis,setAnalysis]=useState<MealAnalysis|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[displayName,setDisplayName]=useState('Your nutrition'),[aiReady,setAiReady]=useState<boolean|null>(null),[aiConfigured,setAiConfigured]=useState<boolean|null>(null),[referenceReady,setReferenceReady]=useState<boolean|null>(null),[weightBases,setWeightBases]=useState<Array<{weight:number;nutrition:Nutrition}>>([]),[weightDrafts,setWeightDrafts]=useState<string[]>([]),inputRef=useRef<HTMLInputElement>(null),analyzeLock=useRef(false),saveLock=useRef(false),analysisAbort=useRef<AbortController|null>(null),cancelRequested=useRef(false);
 useEffect(()=>{try{setDisplayName(localStorage.getItem('spartan-profile-name')||'Your nutrition')}catch{}const controller=new AbortController();fetch('/api/status',{signal:controller.signal,cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('Status unavailable');return r.json()}).then(v=>{setAiConfigured(Boolean(v.aiConfigured));setAiReady(Boolean(v.analysisAvailable??(v.aiConfigured&&v.modelAvailable)));setReferenceReady(Boolean(v.nutritionReferenceConfigured));}).catch(()=>{if(!controller.signal.aborted){setAiConfigured(false);setAiReady(false);setReferenceReady(false);}});return()=>controller.abort();},[]);
 useEffect(()=>{if(tab!=='today'&&tab!=='history')return;let active=true;import('../lib/db').then(m=>m.listMeals()).then(items=>{if(active)setMeals(items)}).catch(()=>{if(active)setError('Meal history could not be read from this device.')});return()=>{active=false}},[tab]);
 const today=useMemo(()=>meals.filter(m=>new Date(m.createdAt).toDateString()===new Date().toDateString()),[meals]);
 const todayTotals=useMemo(()=>calculateTotals(today.flatMap(m=>m.items)),[today]);
 const reviewTotals=useMemo(()=>analysis?calculateTotals(analysis.items):empty,[analysis]);
 const macroCheck=useMemo(()=>analysis?assessMealMacroConsistency(analysis.items):null,[analysis]);
 const acceptPhoto=async(picked:File)=>{setError('');setNotice('');setAnalysis(null);try{const ready=await preparePhoto(picked);const preview=await readUrl(ready);setFile(ready);setPhoto(preview);setTab('scan');}catch(err){setError(err instanceof Error?err.message:'Photo could not be prepared.');}};
 const choosePhoto=async(e:ChangeEvent<HTMLInputElement>)=>{const picked=e.target.files?.[0];e.target.value='';if(!picked)return;await acceptPhoto(picked);};
 const analyze=async()=>{
  if(!file||analyzeLock.current)return;
  analyzeLock.current=true;
  cancelRequested.current=false;
  const controller=new AbortController();
  analysisAbort.current=controller;
  const timeoutId=setTimeout(()=>controller.abort(),55000);
  setBusy(true);setError('');setNotice('');
  try{
   const body=new FormData();body.append('image',file,'meal-photo.jpg');
   const response=await fetch('/api/analyze',{method:'POST',body,signal:controller.signal});
   const data=await response.json().catch(()=>null);
   if(!response.ok)throw new Error(typeof data?.error==='string'?data.error:'Analysis failed. Retry the same photo.');
   if(!isValidAnalysisResponse(data))throw new Error('The analysis response failed client validation. Your photo remains selected; retry the analysis.');
   const result=data as MealAnalysis;
   setWeightBases(result.items.map(item=>({weight:item.estimatedWeightGrams,nutrition:item.nutrition})));
   setWeightDrafts(result.items.map(item=>String(item.estimatedWeightGrams)));
   setAnalysis(result);setTab('results');
  }catch(err){
   if(cancelRequested.current)setError('Analysis cancelled. Your selected photo is still available.');
   else if(controller.signal.aborted)setError('Analysis timed out. Your selected photo is still available; retry when ready.');
   else setError(err instanceof Error?err.message:'Analysis failed. Retry the same photo.');
  }finally{
   clearTimeout(timeoutId);
   if(analysisAbort.current===controller)analysisAbort.current=null;
   cancelRequested.current=false;analyzeLock.current=false;setBusy(false);
  }
 };
 const cancelAnalysis=()=>{
  if(!analyzeLock.current)return;
  cancelRequested.current=true;
  analysisAbort.current?.abort();
 };
 const changeWeight=(index:number,raw:string)=>{setWeightDrafts(prev=>{const next=[...prev];next[index]=raw;return next;});if(!raw.trim())return;const value=Math.round(Number(raw));if(!Number.isFinite(value)||value<1||value>3000)return;const base=weightBases[index];if(!base)return;setAnalysis(current=>current?({...current,items:current.items.map((item,i)=>i!==index?item:{...item,nutrition:scaleNutrition(base.nutrition,base.weight,value),estimatedWeightGrams:value,estimatedServing:`about ${value} g`})}):current);};
 const save=async()=>{
  if(!analysis||reviewTotals.calories<=0||saveLock.current)return;
  saveLock.current=true;setError('');
  const meal:SavedMeal={...analysis,nutritionValidation:macroCheck??undefined,id:crypto.randomUUID(),photo,createdAt:new Date().toISOString(),totals:reviewTotals};
  try{
   const db=await import('../lib/db');await db.saveMeal(meal);setMeals(prev=>[meal,...prev]);
   setFile(null);setPhoto('');setAnalysis(null);setWeightBases([]);setWeightDrafts([]);setTab('today');setNotice('Saved to your meal log.');
   if(inputRef.current)inputRef.current.value='';
  }catch{setError('Save failed. Your analysis is still open; retry saving.');}
  finally{saveLock.current=false;}
 };
 const removeItem=(index:number)=>{if(!analysis)return;const items=analysis.items.filter((_,i)=>i!==index);if(!items.length){setError('At least one food item must remain.');return;}setAnalysis({...analysis,items});setWeightBases(prev=>prev.filter((_,i)=>i!==index));setWeightDrafts(prev=>prev.filter((_,i)=>i!==index));};
 const resetScan=()=>{setFile(null);setPhoto('');setAnalysis(null);setWeightBases([]);setWeightDrafts([]);setTab('scan');setError('');if(inputRef.current)inputRef.current.value='';};
 const cameraFirst=tab==='scan'&&!photo;
 return <main className={cameraFirst?'shell camera-shell':'shell'}>
 {!cameraFirst&&<header className="topbar"><button className="brand" onClick={()=>setTab('today')}><span>my</span>Diet</button><div className="topmeta"><i/>SPARTAN NUTRITION</div></header>}
 {error&&<div className="alert" role="alert">{error}<button onClick={()=>setError('')}>×</button></div>}{notice&&<div className="notice" role="status">{notice}</div>}
 <input ref={inputRef} className="hidden" type="file" accept="image/*" onChange={choosePhoto}/>
 {tab==='today'&&<section className="page"><div className="eyebrow">{new Date().toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'})}</div><h1>Today, <em>in focus.</em></h1><p className="subhead">Your nutrition, built from the meals you log.</p><div className="hero-card"><div className="hero-number"><span>CALORIES LOGGED</span><strong>{fmt(todayTotals.calories)}</strong><small>kcal today</small></div><div className="macro-grid"><Macro label="Protein" value={todayTotals.proteinGrams}/><Macro label="Carbs" value={todayTotals.carbohydrateGrams}/><Macro label="Fat" value={todayTotals.fatGrams}/></div><div className="card-foot"><span>{today.length} meals logged today</span><span>ESTIMATED NUTRITION</span></div></div><div className="section-head"><div><span className="eyebrow">YOUR LOG</span><h2>Recent meals</h2></div><button className="text-button" onClick={()=>setTab('history')}>View all ↗</button></div>{today.length?<div className="meal-list">{today.slice(0,5).map(m=><MealCard key={m.id} meal={m}/>)}</div>:<div className="empty"><div className="plus">＋</div><strong>Start with a scan.</strong><p>Photograph a meal to identify visible foods and estimate portions and macros.</p><button className="primary" onClick={()=>setTab('scan')}>Scan a meal ↗</button></div>}</section>}
 {tab==='scan'&&!photo&&<CameraCapture onCapture={acceptPhoto} onLibrary={()=>inputRef.current?.click()}/>}
 {tab==='scan'&&photo&&<section className="page"><div className="eyebrow">CAPTURE / 01</div><h1>Review your <em>meal.</em></h1><p className="subhead">Check the photo before requesting an itemized nutrition estimate.</p><div className="upload-card" aria-busy={busy}><img className="photo-preview" src={photo} alt="Meal ready for analysis"/>{busy&&<div className="analysis-loader" role="status" aria-live="polite"><span className="analysis-loader-ring" aria-hidden="true"/><b>Analyzing your meal</b><p>Analysis is running. No percentage or completion time is estimated.</p></div>}{busy&&<button className="secondary full" type="button" onClick={cancelAnalysis}>Cancel analysis</button>}<button className="secondary full" disabled={busy} onClick={()=>inputRef.current?.click()}>Replace photo</button><button className="primary full" disabled={!file||busy} onClick={analyze}>{busy?<><i className="spinner"/>Analyzing photo…</>:'Analyze meal'}<span>↗</span></button>{aiReady===false&&<p className="fineprint">Both providers failed their last health check. You can still retry; the server will make fresh OpenAI and Gemini attempts.</p>}<p className="fineprint">AI estimates only. Photos cannot establish exact weights or hidden ingredients.</p></div><div className="process-list">{['Identify visible foods','Estimate portions','Calculate itemized macros'].map((v,i)=><div key={v}><span>0{i+1}</span><b>{v}</b></div>)}</div></section>}
 {tab==='results'&&analysis&&<section className="page"><div className="eyebrow">ANALYSIS / REVIEW</div><h1>Review your <em>plate.</em></h1><p className="subhead">{analysis.mealName}. Adjust estimated weights before saving.</p>{photo&&<FoodAnnotationOverlay photo={photo} items={analysis.items}/>}<div className="result-total"><span>TOTAL · ESTIMATED</span><strong>{fmt(reviewTotals.calories)} <small>kcal</small></strong><div className="macro-grid"><Macro label="Protein" value={reviewTotals.proteinGrams}/><Macro label="Carbs" value={reviewTotals.carbohydrateGrams}/><Macro label="Fat" value={reviewTotals.fatGrams}/></div></div>{macroCheck&&<div className="macro-check" data-status={macroCheck.total.status}><b>Macro consistency check</b><p>Reported calories: {fmt(macroCheck.total.reportedCalories)} kcal · 4/4/9 macro cross-check: {fmt(macroCheck.total.macroEnergyKcal)} kcal · difference: {fmt(Math.abs(macroCheck.total.differenceKcal))} kcal.</p><p>{macroCheck.total.status==="review"?"Review recommended. The original estimate is retained; no values were silently adjusted.":"Within screening tolerance. This is a plausibility check, not database verification."}</p></div>}<div className="section-head"><div><span className="eyebrow">{analysis.items.length} DETECTED ITEMS</span><h2>Food breakdown</h2></div></div><div className="food-list">{analysis.items.map((item,i)=><div className="food-row" key={item.id||i}><div className="food-top"><div><b>{item.name}</b><small className="food-source">{item.source==="usda-reference"?"USDA reference · FDC "+item.usdaMatch?.fdcId:"AI visual estimate"}</small><small className="food-source">Model-reported signals · food {Math.round(item.foodConfidence*100)}% · portion {Math.round(item.portionConfidence*100)}% · not calibrated</small></div><span>{fmt(item.nutrition.calories)} kcal</span></div><div className="food-controls"><label>Estimated weight <input type="number" min="1" max="3000" step="1" inputMode="numeric" aria-label={`Estimated weight in grams for ${item.name}`} value={weightDrafts[i]??String(item.estimatedWeightGrams)} onChange={e=>changeWeight(i,e.target.value)} onBlur={()=>setWeightDrafts(prev=>prev.map((v,j)=>j===i?String(analysis.items[i]?.estimatedWeightGrams??v):v))}/> g</label><span>P {dec(item.nutrition.proteinGrams)} · C {dec(item.nutrition.carbohydrateGrams)} · F {dec(item.nutrition.fatGrams)} g</span><button onClick={()=>removeItem(i)}>Remove</button></div>{item.assumptions?.length>0&&<p className="assumption">{item.assumptions.join(' ')}</p>}</div>)}</div>{(analysis.assumptions?.length||analysis.uncertainties?.length)>0&&<div className="uncertainty"><b>Assumptions &amp; uncertainty</b>{[...(analysis.assumptions||[]),...(analysis.uncertainties||[])].map((v,i)=><p key={i}>• {v}</p>)}</div>}<p className="fineprint">{analysis.nutritionBasis||'AI visual estimate'}. Estimates vary with ingredients and preparation. Review before logging.</p><div className="action-stack"><button className="primary full" onClick={save}>Save to meal log ↗</button><button className="secondary full" onClick={resetScan}>Retake photo</button></div></section>}
 {tab==='results'&&!analysis&&<section className="page"><h1>Nothing to <em>review.</em></h1><button className="primary" onClick={()=>setTab('scan')}>Start a scan</button></section>}
 {tab==='history'&&<section className="page"><div className="eyebrow">YOUR DATA / LOCAL</div><h1>Meal <em>history.</em></h1><p className="subhead">Saved on this device. Your local meal history stays on this device.</p>{meals.length?<div className="meal-list">{meals.map(m=><MealCard key={m.id} meal={m}/>)}</div>:<div className="empty"><strong>No meals saved yet.</strong><p>Your saved analyses will appear here.</p><button className="primary" onClick={()=>setTab('scan')}>Scan a meal</button></div>}</section>}
 {tab==='profile'&&<section className="page"><div className="eyebrow">PREFERENCES / DEVICE</div><h1>Your <em>space.</em></h1><p className="subhead">Local preferences for this demo.</p><div className="profile-card"><label>Display label<input value={displayName} onChange={e=>{setDisplayName(e.target.value);try{localStorage.setItem('spartan-profile-name',e.target.value)}catch{}}}/></label><div className="setting"><span>Meal storage</span><b>On this device</b></div><div className="setting"><span>Nutrition engine</span><b>OpenAI primary · Gemini fallback</b></div><div className="setting"><span>Nutrition reference</span><b>{referenceReady===null?"Checking…":referenceReady?"USDA FoodData Central":"AI estimate only"}</b></div><div className="setting"><span>AI status</span><b>{aiReady===null?'Checking…':aiReady?'Available':aiConfigured?'Temporarily unavailable':'Not configured'}</b></div><div className="setting"><span>Portions</span><b>Estimated · editable</b></div></div><p className="fineprint">No exact food weights are inferred from photographs. Review AI estimates before saving.</p></section>}
 {!cameraFirst&&<nav className="bottom-nav"><Nav active={tab==='today'} kind="home" label="Today" onClick={()=>{setTab('today');setError('');setNotice('')}}/><Nav active={tab==='scan'||tab==='results'} kind="scan" label="Scan" onClick={()=>{setTab('scan');setError('');setNotice('')}}/><Nav active={tab==='history'} kind="history" label="History" onClick={()=>{setTab('history');setError('');setNotice('')}}/><Nav active={tab==='profile'} kind="profile" label="Profile" onClick={()=>{setTab('profile');setError('');setNotice('')}}/></nav>}
 </main>;
}
