export const MYDIET_DESIGN_TOKENS = Object.freeze({
  color: {
    canvas: '#050505',
    surface: '#101010',
    text: '#F5F5F5',
    secondary: '#A0A0A0',
    muted: '#747474',
    lime: '#B7F000',
    leader: '#D8D8D8',
    divider: '#292929',
    error: '#FF8D7A',
  },
  spacing: [4, 8, 12, 16, 20, 24, 32],
  radius: { control: 8, compact: 12, major: 18 },
  touchTarget: 44,
  fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", sans-serif',
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Return a safe normalized center point for an AI-provided bounding box.
 * A missing, malformed, or zero-area box returns null rather than inventing
 * an annotation location.
 */
export function getFoodAnchor(item) {
  const box = item?.boundingBox;
  if (!box || ![box.x, box.y, box.width, box.height].every(Number.isFinite)) return null;
  if (box.width <= 0 || box.height <= 0) return null;
  const left = clamp(box.x, 0, 1);
  const top = clamp(box.y, 0, 1);
  const right = clamp(box.x + box.width, 0, 1);
  const bottom = clamp(box.y + box.height, 0, 1);
  if (right <= left || bottom <= top) return null;
  const x = (left + right) / 2;
  const y = (top + bottom) / 2;
  return { x, y, side: x < 0.5 ? 'left' : 'right' };
}

/**
 * Create a stable, non-destructive annotation model from the API's item list.
 * Items without valid bounding boxes are intentionally omitted from pins;
 * they must still be rendered in the itemized food list.
 */
export function buildFoodAnnotations(items = []) {
  return items.flatMap((item, index) => {
    const anchor = getFoodAnchor(item);
    if (!anchor) return [];
    return [{
      id: item.id || `food-${index + 1}`,
      name: item.name,
      calories: item.nutrition?.calories ?? null,
      anchor,
    }];
  }).sort((a, b) => a.anchor.y - b.anchor.y);
}

/**
 * Macro energy split derived from standard 4/4/9 factors. These percentages
 * describe macro-derived energy only, not the model's reported calorie total.
 * Returns null when all macro values are zero or invalid.
 */
export function getMacroEnergyDistribution(nutrition) {
  const protein = Number(nutrition?.proteinGrams);
  const carbs = Number(nutrition?.carbohydrateGrams);
  const fat = Number(nutrition?.fatGrams);
  if (![protein, carbs, fat].every(value => Number.isFinite(value) && value >= 0)) return null;
  const energy = { protein: protein * 4, carbs: carbs * 4, fat: fat * 9 };
  const total = energy.protein + energy.carbs + energy.fat;
  if (total <= 0) return null;
  const raw = {
    protein: energy.protein / total * 100,
    carbs: energy.carbs / total * 100,
    fat: energy.fat / total * 100,
  };
  const rounded = {
    protein: Math.round(raw.protein),
    carbs: Math.round(raw.carbs),
    fat: Math.round(raw.fat),
  };
  const drift = 100 - rounded.protein - rounded.carbs - rounded.fat;
  const largest = Object.keys(raw).sort((a, b) => raw[b] - raw[a])[0];
  rounded[largest] += drift;
  return rounded;
}

/**
 * Keep the two model-provided signals distinct. These are model-reported
 * scores, not calibrated probabilities or nutrition confidence intervals.
 */
export function getModelReportedSignals(item) {
  const normalize = value => Number.isFinite(value) && value >= 0 && value <= 1
    ? Math.round(value * 100)
    : null;
  return {
    foodIdentification: normalize(item?.foodConfidence),
    portionEstimate: normalize(item?.portionConfidence),
    disclosure: 'Model-reported signal; not independently calibrated.',
  };
}

/** Format a visual weight estimate without implying measurement precision. */
export function formatApproximateWeight(grams) {
  if (!Number.isFinite(grams) || grams <= 0) return null;
  const rounded = Math.round(grams / 5) * 5;
  return `~${rounded} g`;
}

/**
 * Honest loader states for the current non-streaming analysis endpoint.
 * There is deliberately no percentage or simulated sub-stage progress.
 */
export function getAnalysisMotionState(state) {
  const states = {
    idle: { visible: false, label: '', motion: 'none' },
    analyzing: { visible: true, label: 'Analyzing meal', motion: 'indeterminate-sweep' },
    success: { visible: false, label: 'Analysis ready', motion: 'none' },
    error: { visible: false, label: 'Analysis could not be completed', motion: 'none' },
  };
  return states[state] || states.idle;
}
