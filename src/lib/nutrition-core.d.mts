import type {FoodItem,Nutrition,MealMacroConsistency,MacroConsistencyCheck} from './types';
export function calculateTotals(items:Pick<FoodItem,'nutrition'>[]):Nutrition;
export function scaleNutrition(n:Nutrition,oldWeight:number,newWeight:number):Nutrition;
export function assessMacroConsistency(n:Nutrition):MacroConsistencyCheck;
export function assessMealMacroConsistency(items:FoodItem[]):MealMacroConsistency;