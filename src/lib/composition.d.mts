import type {FoodItem} from './types';
export function createFoodPins(items?:FoodItem[]):Array<{id:string;name:string;calories:number|null;box:{x:number;y:number;width:number;height:number}}>;
export function mapNormalizedBoxToStage(box:{x:number;y:number;width:number;height:number},imageWidth:number,imageHeight:number,stageWidth:number,stageHeight:number):{x:number;y:number;width:number;height:number}|null;
