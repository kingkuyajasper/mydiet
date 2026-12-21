import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFoodPins,mapNormalizedBoxToStage} from '../lib/composition.mjs';

const food=(id,box)=>({id,name:id,nutrition:{calories:123},boundingBox:box});
test('creates pins only from valid normalized model boxes',()=>{
 const pins=createFoodPins([
  food('a',{x:.1,y:.2,width:.3,height:.4}),
  food('b',null),
  food('c',{x:.9,y:.2,width:.3,height:.2}),
 ]);
 assert.equal(pins.length,1);
 assert.equal(pins[0].id,'a');
 assert.deepEqual(pins[0].box,{x:.1,y:.2,width:.3,height:.4});
});
test('keeps missing boxes out of the annotation overlay',()=>{
 assert.deepEqual(createFoodPins([food('unlocated',null)]),[]);
});
test('maps boxes through object-fit contain letterboxing',()=>{
 assert.deepEqual(mapNormalizedBoxToStage({x:.25,y:.25,width:.5,height:.5},400,200,400,400),{
  x:100,y:150,width:200,height:100,
 });
});
test('rejects invalid image and stage dimensions',()=>{
 assert.equal(mapNormalizedBoxToStage({x:0,y:0,width:.5,height:.5},0,100,100,100),null);
 assert.equal(mapNormalizedBoxToStage({x:0,y:0,width:.5,height:.5},100,100,0,100),null);
});
