# MyDiet M01–M06 Design System & Engineering Handoff

Status: Design-preparation package complete; visual production and app integration remain separate approval gates.
Base: `feat/camera-first-capture`
Branch: `design/mydiet-m01-m06`

## Product and visual direction

The analysis screen is a photographic instrument panel, not a generic dashboard. The meal photograph remains the primary visual surface. Use the supplied annotated-meal reference as the composition target: restrained black/charcoal framing, white technical labels and connector rules, electric-lime accents, compact uppercase metadata, and a strong bottom nutrition summary. The actual image must never be regenerated, altered, or replaced by illustrative food imagery in the analysis result.

### 1. Design tokens

| Token | Value | Use |
|---|---|---|
| Canvas | `#050505` | App background |
| Surface | `#101010` | Secondary panels only |
| Text primary | `#F5F5F5` | Main labels and values |
| Text secondary | `#A0A0A0` | Explanations and units |
| Muted | `#747474` | Tertiary metadata |
| Accent lime | `#B7F000` | Brand emphasis, active state, macro bars |
| Rule | `#D8D8D8` | Fine annotation leaders |
| Divider | `#292929` | Structural separators |
| Error | `#FF8D7A` | Errors only |

Typography: system-first stack (`-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", sans-serif`). Do not download fonts at runtime for core layout. Use tabular numerals for calories, weights, and macros. Labels are compact, uppercase, lightly tracked; values are larger and high contrast.

Spacing scale: 4, 8, 12, 16, 20, 24, 32 px. Corner radii: 8 px for controls, 12 px for compact panels, 18 px maximum for major surfaces. Prefer rules and whitespace over nested cards. Minimum touch target 44×44 px. Respect safe areas and dynamic viewport units.

### 2. Responsive composition

- iPhone portrait is the reference layout; design at 390×844 CSS px and verify at 320×568, 375×812, 430×932.
- Keep the meal image at the center of the result. Preserve its aspect ratio; use `object-fit: contain` for annotated analysis so no food is cropped out.
- On narrow screens, never force seven labels around a full-bleed image if they become unreadable. Use two modes: a compact image annotation view with tap-to-select pins, and an accessible itemized list directly below.
- Annotation leaders and labels must not obscure the food. If there is insufficient room, move the label into a side/bottom rail and retain a visible pin on the food.
- Bottom total summary may become a compact sticky footer only when it does not cover the last food item or device safe area.
- At larger widths, expand the image stage and distribute callouts on both sides.

### 3. M01 — Food identification callouts

Input: `FoodItem.name`, `FoodItem.nutrition.calories`, and optional normalized `boundingBox` (`x`, `y`, `width`, `height`, each 0–1).

- Show only items returned by the analysis API. Do not add inferred foods.
- When a valid bounding box exists, anchor a small pin at its center and draw a thin leader to the corresponding label.
- Use the original photo's coordinate space. Account for letterboxing/object-fit offsets before converting normalized coordinates to rendered pixels.
- When no box exists, do not fabricate a connector. Keep that item in the ordered food list and mark its location as unannotated.
- Use stable item IDs for React keys and selection state. Tapping a label/pin highlights the same item in the list.
- Labels contain food name and estimated calories. Keep long names to two lines; expose the full text to assistive technology.
- Connector collision policy: order labels by anchor Y, alternate sides where possible, enforce minimum vertical separation, and move overflow labels to the list instead of drawing crossing lines.
- The annotation overlay is non-destructive and must not write to the source image.

### 4. M02 — Portion and weight estimates

- Show estimated grams and the model-provided household serving description when present.
- Prefix weights with an approximation marker (for example, `~125 g`); do not present photo-derived weight as measured.
- Preserve the existing editable weight workflow. Validate 1–3000 g; on invalid or blank input, do not silently mutate nutrition.
- When weight changes, scale the item's current estimate from its original baseline exactly once; avoid compounding ratios across repeated edits.
- State assumptions (cooked/raw, edible portion, visible serving scale) only when supplied by the analysis.
- Missing or implausible portion data must be shown as unavailable/review-needed, never replaced with a guessed exact number.

### 5. M03 — Item-level macro breakdown

- Every food row shows kcal and P/C/F in grams.
- Keep units explicit and consistent: kcal; g for protein, carbohydrate, fat and weight.
- Values are estimates and should use restrained rounding. Never imply lab precision.
- Retain the source item values and allow a user to remove an incorrectly identified item.
- Macro rows must update from the same analysis object as the summary; no duplicate manually maintained totals.

### 6. M04 — Total nutrition summary

- Sum item-level nutrition values using the existing `calculateTotals` helper.
- Show total estimated kcal first, then protein, carbohydrates and fat.
- Macro percentage bars are derived from macro energy using 4/4/9 kcal-per-gram factors. Label them as macro energy distribution; do not imply these percentages are percentages of the model's stated calorie total because food-specific energy, fiber, rounding, and missing components can create differences.
- Recompute totals after edits/removals. Preserve the existing save/history contract.
- Do not add a daily goal or target unless the user has configured one.

### 7. M05 — Confidence and uncertainty

The current API schema exposes separate model-reported `foodConfidence` and `portionConfidence` values from 0–1, plus item assumptions and analysis-level uncertainties.

- Keep identification and portion signals separate; do not average them into one score.
- If shown numerically, label them “model-reported signal” and disclose that they are not independently calibrated probabilities.
- Show uncertainty notes next to the affected item when available; keep global assumptions below the item list.
- Do not manufacture a ± percentage interval or confidence band. The current API does not return a statistically calibrated nutrition interval.
- If the value is absent or invalid, show “Not assessed,” not 0%.
- Avoid green-as-good certainty semantics. Lime is an accent, not a claim of accuracy.

### 8. M06 — Analysis/loading motion

The current server endpoint returns one completed analysis response; it does not stream independently verified stages or percentage progress. Therefore M06 must be honest:

- Idle: no loader.
- Request active: one restrained scanning sweep/line over a darkened copy of the captured photo, plus “Analyzing meal”.
- Success: remove loader only after a validated response is received; transition to the results view.
- Error/timeout: stop animation, preserve the selected photo, show retryable error copy.
- No fabricated 0–100% progress and no claims that the model has completed “identification”, “portioning”, or “macro calculation” sub-stages unless the backend later exposes real stage events.
- Respect `prefers-reduced-motion`; provide a static status treatment.
- Motion should be short and quiet: 1.6–2.2 s sweep cycle, linear translation, no flashing, no perpetual pulsing of text.

### 9. AI-to-UI data contract

The existing source of truth is `src/lib/types.ts` and server validation is `src/lib/schema.ts`. Do not create a parallel nutrition model.

Current item contract:
- `id`, `name`, `category`
- `estimatedWeightGrams`, `estimatedServing`, `cookingMethod`
- `nutrition.calories`, `proteinGrams`, `carbohydrateGrams`, `fatGrams`
- `foodConfidence`, `portionConfidence`
- `assumptions`, nullable normalized `boundingBox`
- `source` and optional USDA match metadata

Analysis-level fields: `mealName`, `items`, `assumptions`, `uncertainties`, `nutritionBasis`, `totals`, `createdAt`, `model` at the API boundary.

UI rules:
- Treat API output as untrusted until the existing Zod schema has validated it server-side.
- Keep nullable/absent values nullable; do not fill gaps with invented numbers.
- Recalculate displayed totals from the current item array rather than trusting stale totals after edits.
- Keep the original photo and analysis payload available through retry/save.
- Do not expose API keys or provider secrets to the client.

### 10. iPhone and acceptance checklist

Before visual assets are accepted:
- [ ] iPhone Safari camera permission is initiated only by a direct user action.
- [ ] Captured photo remains unchanged and correctly oriented.
- [ ] Annotation coordinates align at all tested viewport sizes and image aspect ratios.
- [ ] Items without boxes remain available in the list without fake leaders.
- [ ] Long labels, seven-plus items, and overlapping boxes remain readable.
- [ ] Weight edits recalculate only the edited item's nutrition and then the total.
- [ ] Removing an item updates item count, macros, calories, and saved meal.
- [ ] Macro percentages use 4/4/9 and are labeled accurately.
- [ ] Confidence labels are explicitly model-reported and not calibrated.
- [ ] Loader is indeterminate, cancellable on error, and reduced-motion compatible.
- [ ] Save/history behavior remains unchanged.
- [ ] 320, 375, 390, and 430 px portrait widths have no horizontal overflow.
- [ ] VoiceOver can navigate the food list and each annotation has an accessible equivalent.
- [ ] Production deployment remains untouched until review and explicit approval.

## Handoff boundary

This package completes the design-preparation work (tasks 1–10): design tokens, M01–M06 component contracts, responsive rules, AI/UI contract, loading-state truthfulness, and acceptance tests. It does not claim that Jessica's final visual assets exist, that an annotated result screen has been integrated, or that physical-device tests have passed. The app's production branch and live deployment are not modified by this design package.
