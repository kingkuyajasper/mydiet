import {z} from 'zod';

const nutrition=z.object({
  calories:z.number().finite().min(0).max(5000),
  proteinGrams:z.number().finite().min(0).max(500),
  carbohydrateGrams:z.number().finite().min(0).max(1000),
  fatGrams:z.number().finite().min(0).max(500)
});

const boundingBox=z.object({
  x:z.number().min(0).max(1),
  y:z.number().min(0).max(1),
  width:z.number().min(0.02).max(1),
  height:z.number().min(0.02).max(1)
}).nullable().refine(
  box=>box===null||(box.x+box.width<=1.001&&box.y+box.height<=1.001),
  {message:'Food annotation must remain within the image bounds.'}
);

export const analysisSchema=z.object({
  mealName:z.string().min(1).max(100),
  items:z.array(z.object({
    id:z.string().min(1).max(60),
    name:z.string().min(1).max(100),
    category:z.enum(['protein','vegetable','fruit','grain','dairy','fat','other']),
    estimatedWeightGrams:z.number().finite().min(1).max(3000),
    estimatedServing:z.string().min(1).max(80),
    cookingMethod:z.string().max(80).nullable(),
    nutrition,
    foodConfidence:z.number().min(0).max(1),
    portionConfidence:z.number().min(0).max(1),
    assumptions:z.array(z.string().max(180)).max(8),
    boundingBox
  })).max(20),
  assumptions:z.array(z.string().max(220)).max(12).default([]),
  uncertainties:z.array(z.string().max(220)).max(12),
  nutritionBasis:z.string().max(300).default('AI visual estimate; not a laboratory measurement.')
});