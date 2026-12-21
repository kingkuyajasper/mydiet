import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessMacroConsistency,assessMealMacroConsistency,calculateTotals,scaleNutrition} from '../lib/nutrition-core.mjs';
import {enrichFoodItemsWithUsda,scoreFdcMatch} from '../lib/usda.mjs';

test('sums item-level nutrients deterministically',()=>{
  assert.deepEqual(calculateTotals([
    {nutrition:{calories:120,proteinGrams:12,carbohydrateGrams:8,fatGrams:4}},
    {nutrition:{calories:80,proteinGrams:6,carbohydrateGrams:10,fatGrams:3}}
  ]),{calories:200,proteinGrams:18,carbohydrateGrams:18,fatGrams:7});
});

test('scales nutrients for changed portion weight',()=>{
  assert.deepEqual(scaleNutrition({calories:200,proteinGrams:20,carbohydrateGrams:10,fatGrams:8},100,150),
    {calories:300,proteinGrams:30,carbohydrateGrams:15,fatGrams:12});
});

test('handles zero prior weight safely',()=>{
  assert.equal(scaleNutrition({calories:10,proteinGrams:1,carbohydrateGrams:1,fatGrams:1},0,100).calories,1000);
});

test('flags material calorie-to-macro discrepancies without changing values',()=>{
  const nutrition={calories:500,proteinGrams:10,carbohydrateGrams:10,fatGrams:10};
  const check=assessMacroConsistency(nutrition);
  assert.equal(check.macroEnergyKcal,170);
  assert.equal(check.differenceKcal,330);
  assert.equal(check.status,'review');
  assert.equal(nutrition.calories,500);
});

test('accepts a plausible 4/4/9 result within screening tolerance',()=>{
  const check=assessMacroConsistency({calories:200,proteinGrams:20,carbohydrateGrams:10,fatGrams:8});
  assert.equal(check.macroEnergyKcal,192);
  assert.equal(check.status,'within-tolerance');
});

test('rechecks item and meal totals after portion edits',()=>{
  const result=assessMealMacroConsistency([
    {id:'a',name:'Rice',nutrition:{calories:200,proteinGrams:4,carbohydrateGrams:44,fatGrams:0.5}},
    {id:'b',name:'Chicken',nutrition:{calories:165,proteinGrams:31,carbohydrateGrams:0,fatGrams:3.6}}
  ]);
  assert.equal(result.items.length,2);
  assert.equal(result.total.reportedCalories,365);
  assert.ok(['within-tolerance','review'].includes(result.total.status));
});
test('matches specific USDA food descriptions without accepting unrelated foods',()=>{
  assert.ok(scoreFdcMatch('chicken breast','Chicken, broilers or fryers, breast, meat only, cooked, roasted')>=0.65);
  assert.ok(scoreFdcMatch('fried rice','Rice, white, long-grain, regular, cooked')<0.65);
});

test('keeps AI estimates when no USDA key is configured',async()=>{
  const item={id:'rice',name:'Rice',category:'grain',estimatedWeightGrams:150,estimatedServing:'about 150 g',cookingMethod:'cooked',nutrition:{calories:190,proteinGrams:4,carbohydrateGrams:42,fatGrams:0.5},foodConfidence:0.9,portionConfidence:0.6,assumptions:[],boundingBox:null,source:'ai-estimate'};
  const result=await enrichFoodItemsWithUsda([item],undefined);
  assert.equal(result.status,'not-configured');
  assert.equal(result.matchedCount,0);
  assert.equal(result.items[0].source,'ai-estimate');
  assert.equal(result.items[0].nutrition.calories,190);
});

test('scales a confident USDA reference to the estimated portion',async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({foods:[{
    fdcId:12345,
    description:'Chicken, broilers or fryers, breast, meat only, cooked, roasted',
    foodNutrients:[
      {nutrientId:1008,value:165},
      {nutrientId:1003,value:31},
      {nutrientId:1005,value:0},
      {nutrientId:1004,value:3.6}
    ]
  }]}),{status:200,headers:{'Content-Type':'application/json'}});
  try{
    const item={id:'chicken',name:'Chicken breast',category:'protein',estimatedWeightGrams:150,estimatedServing:'about 150 g',cookingMethod:'roasted',nutrition:{calories:250,proteinGrams:40,carbohydrateGrams:0,fatGrams:5},foodConfidence:0.9,portionConfidence:0.6,assumptions:[],boundingBox:null,source:'ai-estimate'};
    const result=await enrichFoodItemsWithUsda([item],'test-key');
    assert.equal(result.status,'matched');
    assert.equal(result.matchedCount,1);
    assert.equal(result.items[0].source,'usda-reference');
    assert.equal(result.items[0].usdaMatch.fdcId,12345);
    assert.equal(result.items[0].nutrition.calories,247.5);
    assert.equal(result.items[0].nutrition.proteinGrams,46.5);
  }finally{
    globalThis.fetch=originalFetch;
  }
});
