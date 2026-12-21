const round = value => Math.round(value * 10) / 10;

export function calculateTotals(items) {
  return items.reduce((total, item) => ({
    calories: round(total.calories + item.nutrition.calories),
    proteinGrams: round(total.proteinGrams + item.nutrition.proteinGrams),
    carbohydrateGrams: round(total.carbohydrateGrams + item.nutrition.carbohydrateGrams),
    fatGrams: round(total.fatGrams + item.nutrition.fatGrams)
  }), { calories: 0, proteinGrams: 0, carbohydrateGrams: 0, fatGrams: 0 });
}

export function scaleNutrition(nutrition, oldWeight, newWeight) {
  if (!Number.isFinite(oldWeight) || oldWeight <= 0) {
    throw new RangeError('Original food weight must be a finite positive number.');
  }
  if (!Number.isFinite(newWeight) || newWeight <= 0) {
    throw new RangeError('New food weight must be a finite positive number.');
  }
  const fields = ['calories','proteinGrams','carbohydrateGrams','fatGrams'];
  if (!nutrition || fields.some(field => !Number.isFinite(nutrition[field]) || nutrition[field] < 0)) {
    throw new TypeError('Nutrition values must be finite non-negative numbers.');
  }
  const ratio = newWeight / oldWeight;
  return {
    calories: round(nutrition.calories * ratio),
    proteinGrams: round(nutrition.proteinGrams * ratio),
    carbohydrateGrams: round(nutrition.carbohydrateGrams * ratio),
    fatGrams: round(nutrition.fatGrams * ratio)
  };
}

// 4/4/9 is an approximate plausibility screen, not a database or replacement calculation.
// Fiber, sugar alcohols, organic acids and food-specific factors can produce legitimate differences.
// Original values are never silently changed.
export function assessMacroConsistency(nutrition) {
  const reportedCalories = round(nutrition.calories);
  const macroEnergyKcal = round(nutrition.proteinGrams * 4 + nutrition.carbohydrateGrams * 4 + nutrition.fatGrams * 9);
  const differenceKcal = round(reportedCalories - macroEnergyKcal);
  const toleranceKcal = Math.max(25, round(reportedCalories * 0.12));
  return {reportedCalories,macroEnergyKcal,differenceKcal,toleranceKcal,status:Math.abs(differenceKcal)<=toleranceKcal?'within-tolerance':'review'};
}

export function assessMealMacroConsistency(items) {
  return {
    items:items.map(item=>({id:item.id,name:item.name,...assessMacroConsistency(item.nutrition)})),
    total:assessMacroConsistency(calculateTotals(items))
  };
}
