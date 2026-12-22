import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scoreFdcMatch,enrichFoodItemsWithUsda} from '../lib/usda.mjs';

const baseItem = {
  id:'food-1',name:'roasted chicken breast',category:'protein',
  estimatedWeightGrams:150,estimatedServing:'about 150 g',cookingMethod:'roasted',
  nutrition:{calories:300,proteinGrams:40,carbohydrateGrams:0,fatGrams:12},
  foodConfidence:0.9,portionConfidence:0.6,assumptions:[],boundingBox:null,
};

test('FDC matching rewards specific overlap and rejects unrelated records',()=>{
  assert.ok(scoreFdcMatch('roasted chicken breast','Chicken, broilers, breast, meat only, cooked, roasted')>0.8);
  assert.equal(scoreFdcMatch('roasted chicken breast','Apple, raw'),0);
  assert.equal(scoreFdcMatch('','Chicken breast'),0);
});

test('USDA enrichment without a key preserves AI estimate and does not fetch',async()=>{
  const original=globalThis.fetch;
  let called=false;
  globalThis.fetch=async()=>{called=true;throw new Error('unexpected network request');};
  try{
    const result=await enrichFoodItemsWithUsda([baseItem],null);
    assert.equal(called,false);
    assert.equal(result.status,'not-configured');
    assert.equal(result.items[0].source,'ai-estimate');
    assert.equal(result.items[0].nutrition.calories,300);
  }finally{globalThis.fetch=original;}
});

test('USDA enrichment uses a confident FDC match and preserves reference provenance',async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({foods:[{
    fdcId:123456,description:'Chicken, broilers, breast, meat only, cooked, roasted',
    foodNutrients:[
      {nutrientId:1008,value:165},{nutrientId:1003,value:31},
      {nutrientId:1005,value:0},{nutrientId:1004,value:3.6},
    ],
  }]}),{status:200,headers:{'content-type':'application/json'}});
  try{
    const result=await enrichFoodItemsWithUsda([baseItem],'test-key');
    assert.equal(result.status,'matched');
    assert.equal(result.matchedCount,1);
    assert.equal(result.items[0].source,'usda-reference');
    assert.equal(result.items[0].usdaMatch.fdcId,123456);
    assert.equal(result.items[0].nutrition.calories,247.5);
  }finally{globalThis.fetch=original;}
});

test('USDA service failure falls back to AI estimates without dropping foods',async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async()=>new Response('upstream error',{status:503});
  try{
    const result=await enrichFoodItemsWithUsda([baseItem],'test-key');
    assert.equal(result.status,'unavailable');
    assert.equal(result.items.length,1);
    assert.equal(result.items[0].source,'ai-estimate');
    assert.equal(result.items[0].nutrition.calories,300);
  }finally{globalThis.fetch=original;}
});


test('USDA enrichment rejects missing identifiers and non-numeric nutrient values',async()=>{
  const original=globalThis.fetch;
  const invalidFoods=[
    {description:'Chicken, broilers, breast, meat only, cooked, roasted',foodNutrients:[
      {nutrientId:1008,value:165},{nutrientId:1003,value:31},{nutrientId:1005,value:0},{nutrientId:1004,value:3.6},
    ]},
    {fdcId:456,description:'Chicken, broilers, breast, meat only, cooked, roasted',foodNutrients:[
      {nutrientId:1008,value:null},{nutrientId:1003,value:31},{nutrientId:1005,value:0},{nutrientId:1004,value:3.6},
    ]},
  ];
  let index=0;
  globalThis.fetch=async()=>new Response(JSON.stringify({foods:[invalidFoods[index++]]}),{status:200});
  try{
    for(let i=0;i<invalidFoods.length;i++){
      const result=await enrichFoodItemsWithUsda([baseItem],'test-key');
      assert.equal(result.items[0].source,'ai-estimate');
      assert.equal(result.matchedCount,0);
    }
  }finally{globalThis.fetch=original;}
});

test('USDA enrichment preserves healthy matches when one lookup fails',async()=>{
  const original=globalThis.fetch;
  const rice={...baseItem,id:'food-2',name:'white rice',cookingMethod:null,estimatedWeightGrams:100};
  globalThis.fetch=async(_url,options)=>{
    const query=JSON.parse(options.body).query;
    if(query.includes('chicken'))return new Response('upstream error',{status:503});
    return new Response(JSON.stringify({foods:[{
      fdcId:789,description:'Rice, white, long-grain, regular, cooked',
      foodNutrients:[
        {nutrientId:1008,value:130},{nutrientId:1003,value:2.7},
        {nutrientId:1005,value:28},{nutrientId:1004,value:0.3},
      ],
    }]}),{status:200});
  };
  try{
    const result=await enrichFoodItemsWithUsda([baseItem,rice],'test-key');
    assert.equal(result.status,'partial');
    assert.equal(result.items[0].source,'ai-estimate');
    assert.equal(result.items[1].source,'usda-reference');
    assert.equal(result.matchedCount,1);
  }finally{globalThis.fetch=original;}
});

test('USDA enrichment caps external lookups at eight and preserves overflow items',async()=>{
  const original=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async()=>{calls+=1;throw new Error('simulated upstream failure');};
  const items=Array.from({length:9},(_,index)=>({...baseItem,id:'food-'+index,name:'food '+index}));
  try{
    const result=await enrichFoodItemsWithUsda(items,'test-key');
    assert.equal(calls,8);
    assert.equal(result.items.length,9);
    assert.equal(result.skippedCount,1);
    assert.equal(result.items[8].source,'ai-estimate');
    assert.equal(result.status,'unavailable');
  }finally{globalThis.fetch=original;}
});
