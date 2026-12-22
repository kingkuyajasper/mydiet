import {scaleNutrition} from './nutrition-core.mjs';

const STOP_WORDS=new Set(['and','or','the','with','without','fresh','raw','cooked','prepared','food','item','large','small','medium','skinless','boneless','meat','only']);
const round=value=>Math.round(value*100)/100;

function tokens(value){
  return (String(value||'').toLowerCase().match(/[a-z0-9]+/g)||[])
    .filter(word=>word.length>1&&!STOP_WORDS.has(word))
    .map(word=>word.length>4&&word.endsWith('s')?word.slice(0,-1):word);
}

export function scoreFdcMatch(query,description){
  const queryTokens=tokens(query);
  const candidateTokens=tokens(description);
  if(!queryTokens.length||!candidateTokens.length)return 0;
  const matched=queryTokens.filter(token=>candidateTokens.includes(token)).length;
  const coverage=matched/queryTokens.length;
  const precision=matched/candidateTokens.length;
  return round(coverage*0.8+precision*0.2);
}

function isConfidentMatch(query,description,score){
  const queryTokens=tokens(query);
  const candidateTokens=tokens(description);
  if(!queryTokens.length||!candidateTokens.length)return false;
  const coverage=queryTokens.filter(token=>candidateTokens.includes(token)).length/queryTokens.length;
  return queryTokens.length===1?score>=0.8:score>=0.65&&coverage>=0.75;
}

function nutrientValue(food,nutrientId,nutrientNumber){
  const nutrients=Array.isArray(food?.foodNutrients)?food.foodNutrients:[];
  const entry=nutrients.find(item=>Number(item?.nutrientId)===nutrientId||String(item?.nutrientNumber)===nutrientNumber);
  const value=entry?.value;
  return typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
}

function extractNutritionPer100g(food){
  const calories=nutrientValue(food,1008,'208');
  const proteinGrams=nutrientValue(food,1003,'203');
  const carbohydrateGrams=nutrientValue(food,1005,'205');
  const fatGrams=nutrientValue(food,1004,'204');
  if([calories,proteinGrams,carbohydrateGrams,fatGrams].some(value=>value===null))return null;
  return {calories,proteinGrams,carbohydrateGrams,fatGrams};
}

function aiEstimate(item){
  return {...item,source:'ai-estimate',usdaMatch:null};
}

async function lookupItem(item,apiKey){
  const url=new URL('https://api.nal.usda.gov/fdc/v1/foods/search');
  url.searchParams.set('api_key',apiKey);
  const query=[item.name,item.cookingMethod].filter(Boolean).join(' ');
  const response=await fetch(url,{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({query,dataType:['Foundation','SR Legacy','Survey (FNDDS)'],pageSize:8}),
    cache:'no-store',
    signal:AbortSignal.timeout(7000)
  });
  if(!response.ok)throw new Error('USDA FoodData Central request failed: '+response.status);
  const payload=await response.json();
  const candidates=(payload.foods||[])
    .map(food=>({food,score:scoreFdcMatch(item.name,food.description||'')}))
    .filter(entry=>isConfidentMatch(item.name,entry.food.description||'',entry.score))
    .sort((a,b)=>b.score-a.score);
  for(const candidate of candidates){
    const fdcId=Number(candidate.food.fdcId);
    const description=candidate.food.description;
    if(!Number.isSafeInteger(fdcId)||fdcId<=0||typeof description!=='string'||!description.trim())continue;
    const referencePer100g=extractNutritionPer100g(candidate.food);
    if(!referencePer100g)continue;
    const referenceForPortion=scaleNutrition(referencePer100g,100,item.estimatedWeightGrams);
    return {
      ...item,
      nutrition:referenceForPortion,
      source:'usda-reference',
      usdaMatch:{
        fdcId,
        description,
        matchScore:candidate.score,
        referencePer100g,
        referenceForPortion
      }
    };
  }
  return aiEstimate(item);
}

export async function enrichFoodItemsWithUsda(items,apiKey){
  if(!apiKey){
    return {items:items.map(aiEstimate),matchedCount:0,skippedCount:0,status:'not-configured'};
  }
  const lookupLimit=8;
  const targets=items.slice(0,lookupLimit);
  const results=await Promise.all(targets.map(async item=>{
    try{return {item:await lookupItem(item,apiKey),failed:false};}
    catch{return {item:aiEstimate(item),failed:true};}
  }));
  const overflow=items.slice(lookupLimit).map(aiEstimate);
  const normalized=[...results.map(result=>result.item),...overflow];
  const matchedCount=normalized.filter(item=>item.source==='usda-reference').length;
  const failureCount=results.filter(result=>result.failed).length;
  const status=failureCount===results.length&&results.length>0
    ?'unavailable'
    :matchedCount>0
      ?failureCount>0?'partial':'matched'
      :failureCount>0?'unavailable':'no-confident-matches';
  return {items:normalized,matchedCount,skippedCount:overflow.length,status};
}
