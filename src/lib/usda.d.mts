import type {FoodItem,NutritionReferenceStatus} from './types';
export function scoreFdcMatch(query:string,description:string):number;
export function enrichFoodItemsWithUsda(items:FoodItem[],apiKey?:string):Promise<{items:FoodItem[];matchedCount:number;skippedCount:number;status:NutritionReferenceStatus}>;