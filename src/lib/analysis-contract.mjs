const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isFiniteNonNegative = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const nutritionFields = ['calories','proteinGrams','carbohydrateGrams','fatGrams'];
const categories = new Set(['protein','vegetable','fruit','grain','dairy','fat','other']);

function isNutrition(value) {
  if (!isRecord(value)) return false;
  const limits = {calories:5000,proteinGrams:500,carbohydrateGrams:1000,fatGrams:500};
  return nutritionFields.every(key =>
    typeof value[key] === 'number' &&
    Number.isFinite(value[key]) &&
    value[key] >= 0 &&
    value[key] <= limits[key]
  );
}

function isStringArray(value, maxItems, maxLength) {
  return Array.isArray(value) &&
    value.length <= maxItems &&
    value.every(item => typeof item === 'string' && item.length <= maxLength);
}

function isBoundingBox(value) {
  if (value === null) return true;
  if (!isRecord(value)) return false;
  if (!['x','y','width','height'].every(key =>
    typeof value[key] === 'number' && Number.isFinite(value[key])
  )) return false;
  if (value.x < 0 || value.x > 1 || value.y < 0 || value.y > 1) return false;
  if (value.width < 0.02 || value.width > 1 || value.height < 0.02 || value.height > 1) return false;
  return value.x + value.width <= 1.001 && value.y + value.height <= 1.001;
}

export function isValidAnalysisResponse(payload) {
  if (!isRecord(payload)) return false;
  if (typeof payload.mealName !== 'string' || !payload.mealName.trim() || payload.mealName.length > 100) return false;
  if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 20) return false;
  if (!isRecord(payload.totals) || !nutritionFields.every(key => isFiniteNonNegative(payload.totals[key]))) return false;
  if (!isStringArray(payload.assumptions,12,220)) return false;
  if (!isStringArray(payload.uncertainties,12,220)) return false;
  if (typeof payload.nutritionBasis !== 'string' || payload.nutritionBasis.length > 300) return false;

  const ids = new Set();
  for (const item of payload.items) {
    if (!isRecord(item)) return false;
    if (typeof item.id !== 'string' || !item.id.trim() || item.id.length > 60 || ids.has(item.id)) return false;
    ids.add(item.id);
    if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 100) return false;
    if (!categories.has(item.category)) return false;
    if (typeof item.estimatedWeightGrams !== 'number' || !Number.isFinite(item.estimatedWeightGrams) || item.estimatedWeightGrams < 1 || item.estimatedWeightGrams > 3000) return false;
    if (typeof item.estimatedServing !== 'string' || !item.estimatedServing.trim() || item.estimatedServing.length > 80) return false;
    if (item.cookingMethod !== null && (typeof item.cookingMethod !== 'string' || item.cookingMethod.length > 80)) return false;
    if (!isNutrition(item.nutrition)) return false;
    if (typeof item.foodConfidence !== 'number' || !Number.isFinite(item.foodConfidence) || item.foodConfidence < 0 || item.foodConfidence > 1) return false;
    if (typeof item.portionConfidence !== 'number' || !Number.isFinite(item.portionConfidence) || item.portionConfidence < 0 || item.portionConfidence > 1) return false;
    if (!isStringArray(item.assumptions,8,180)) return false;
    if (!isBoundingBox(item.boundingBox)) return false;
  }
  return true;
}
