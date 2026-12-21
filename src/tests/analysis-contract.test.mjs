import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isValidAnalysisResponse} from '../lib/analysis-contract.mjs';

const valid = () => ({
  mealName:'Lunch',
  items:[{
    id:'food-1',name:'Chicken breast',estimatedWeightGrams:150,
    nutrition:{calories:248,proteinGrams:46,carbohydrateGrams:0,fatGrams:5},
    foodConfidence:0.9,portionConfidence:0.55,
    boundingBox:{x:0.1,y:0.2,width:0.3,height:0.4},
  }],
  totals:{calories:248,proteinGrams:46,carbohydrateGrams:0,fatGrams:5},
});

test('accepts a valid analysis response',()=>assert.equal(isValidAnalysisResponse(valid()),true));
test('rejects missing items and empty results',()=>{
  const empty={...valid(),items:[]};
  assert.equal(isValidAnalysisResponse(empty),false);
});
test('rejects non-finite or negative nutrition values',()=>{
  const bad=valid();bad.items[0].nutrition.calories=NaN;
  assert.equal(isValidAnalysisResponse(bad),false);
  const negative=valid();negative.items[0].nutrition.fatGrams=-1;
  assert.equal(isValidAnalysisResponse(negative),false);
});
test('rejects duplicated item identifiers',()=>{
  const bad=valid();bad.items.push({...bad.items[0]});
  assert.equal(isValidAnalysisResponse(bad),false);
});
test('rejects invalid confidence values',()=>{
  const bad=valid();bad.items[0].portionConfidence=1.2;
  assert.equal(isValidAnalysisResponse(bad),false);
});
test('rejects boxes outside normalized image bounds',()=>{
  const bad=valid();bad.items[0].boundingBox={x:0.9,y:0.2,width:0.3,height:0.2};
  assert.equal(isValidAnalysisResponse(bad),false);
});
test('allows missing bounding box without fabricating location',()=>{
  const item=valid();item.items[0].boundingBox=null;
  assert.equal(isValidAnalysisResponse(item),true);
});
