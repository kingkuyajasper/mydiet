const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isFiniteNonNegative = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function isValidAnalysisResponse(payload) {
  if (!isRecord(payload)) return false;
  if (typeof payload.mealName !== 'string' || !payload.mealName.trim()) return false;
  if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 20) return false;
  if (!isRecord(payload.totals)) return false;
  if (!['calories','proteinGrams','carbohydrateGrams','fatGrams'].every(key => isFiniteNonNegative(payload.totals[key]))) return false;

  const ids = new Set();
  for (const item of payload.items) {
    if (!isRecord(item)) return false;
    if (typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)) return false;
    ids.add(item.id);
    if (typeof item.name !== 'string' || !item.name.trim()) return false;
    if (!Number.isFinite(item.estimatedWeightGrams) || item.estimatedWeightGrams < 1 || item.estimatedWeightGrams > 3000) return false;
    if (!isRecord(item.nutrition)) return false;
    if (!['calories','proteinGrams','carbohydrateGrams','fatGrams'].every(key => isFiniteNonNegative(item.nutrition[key]))) return false;
    if (!Number.isFinite(item.foodConfidence) || item.foodConfidence < 0 || item.foodConfidence > 1) return false;
    if (!Number.isFinite(item.portionConfidence) || item.portionConfidence < 0 || item.portionConfidence > 1) return false;
    if (item.boundingBox !== null) {
      const box = item.boundingBox;
      if (!isRecord(box) || !['x','y','width','height'].every(key => Number.isFinite(box[key]) && box[key] >= 0 && box[key] <= 1)) return false;
      if (box.width <= 0 || box.height <= 0 || box.x + box.width > 1.001 || box.y + box.height > 1.001) return false;
    }
  }
  return true;
}
