'use client';

import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import type {FoodItem} from '../lib/types';
import {createFoodPins,mapNormalizedBoxToStage} from '../lib/composition.mjs';

type FoodAnnotationOverlayProps={photo:string;items:FoodItem[]};
type StageMetrics={width:number;height:number;imageWidth:number;imageHeight:number};

export default function FoodAnnotationOverlay({photo,items}:FoodAnnotationOverlayProps){
 const stageRef=useRef<HTMLDivElement>(null);
 const imageRef=useRef<HTMLImageElement>(null);
 const [metrics,setMetrics]=useState<StageMetrics>({width:0,height:0,imageWidth:0,imageHeight:0});

 const measure=useCallback(()=>{
  const stage=stageRef.current;
  const image=imageRef.current;
  if(!stage||!image||!image.naturalWidth||!image.naturalHeight)return;
  const bounds=stage.getBoundingClientRect();
  const next={width:bounds.width,height:bounds.height,imageWidth:image.naturalWidth,imageHeight:image.naturalHeight};
  setMetrics(current=>
   current.width===next.width&&current.height===next.height&&
   current.imageWidth===next.imageWidth&&current.imageHeight===next.imageHeight
    ?current:next
  );
 },[]);

 useEffect(()=>{
  const stage=stageRef.current;
  const image=imageRef.current;
  if(!stage||!image)return;
  measure();
  const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(measure):null;
  observer?.observe(stage);
  observer?.observe(image);
  window.addEventListener('resize',measure);
  return ()=>{
   observer?.disconnect();
   window.removeEventListener('resize',measure);
  };
 },[measure,photo]);

 const pins=useMemo(()=>{
  if(!metrics.width||!metrics.height||!metrics.imageWidth||!metrics.imageHeight)return [];
  return createFoodPins(items).flatMap(pin=>{
   const mapped=mapNormalizedBoxToStage(
    pin.box,metrics.imageWidth,metrics.imageHeight,metrics.width,metrics.height
   );
   return mapped?[{...pin,mapped}]:[];
  });
 },[items,metrics]);

 return <div className="result-photo-stage" ref={stageRef}>
  <img ref={imageRef} className="result-photo" src={photo} alt="Analyzed meal" onLoad={measure} decoding="async"/>
  <div className="food-annotation-layer" aria-hidden="true">
   {pins.map(pin=><div className="food-pin" key={pin.id} style={{
    left:pin.mapped.x,
    top:pin.mapped.y,
    width:pin.mapped.width,
    height:pin.mapped.height,
   }}><span>{pin.name}</span></div>)}
  </div>
 </div>;
}
