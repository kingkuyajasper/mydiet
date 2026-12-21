# Jessica — myDiet / SPARTAN Design System and QA Handoff

**Status:** Design audit and implementation-ready specification  
**Repository:** `kingkuyajasper/mydiet`  
**Branch:** `main`  
**Baseline inspected:** production deployment commit `f29002660a0c5b38f1a39794f36eb011b0f0e616`  
**Scope:** Non-generation design work. No generated imagery, no API credentials, no production environment changes.

## 1. Verified product and implementation baseline

The current product is a camera-first Next.js App Router application using React 19 and TypeScript. The first-run route opens on the camera permission experience. A user can enable the rear camera or choose a photo. The live camera uses a three-second hold-to-capture interaction. The image is prepared once and the same prepared image is used for preview and analysis.

The current results experience includes:
- Meal-level calorie total and protein, carbohydrate and fat totals.
- Itemized foods with estimated weight fields and editable weights.
- AI-estimate versus USDA-reference labeling.
- Model-reported food and portion confidence, explicitly marked as uncalibrated.
- Assumptions, uncertainties and a macro plausibility check.
- Save-to-meal-log and retake actions.

Today, History and Profile are available after leaving the first-run camera experience. Meal history is stored in browser IndexedDB on the current device. The app does not currently implement accounts, Supabase persistence, cross-device sync, or an authenticated identity layer. Do not design copy or states that imply those capabilities exist.

The active vision provider is the server-side OpenAI Responses API. The current default model is `gpt-4.1-mini`. USDA enrichment is optional and the inspected production baseline reports it as not configured. Keep the UI honest about AI estimates and do not imply that food weight is measured by the camera.

## 2. Design-system specification

### 2.1 Visual direction

Preserve the existing SPARTAN direction:
- Near-black canvas and high-contrast white typography.
- Restrained acid-lime accent for primary actions, active navigation and meaningful highlights.
- Minimal chrome; the camera and food photograph remain the dominant visual surfaces.
- Apple-platform typography using the native system stack already present.
- Rounded surfaces only where they establish hierarchy or affordance. Avoid adding decorative cards around every value.
- Keep numeric values tabular and aligned for quick scanning.

Do not introduce a new brand palette, font dependency, icon package or visual framework as part of this pass.

### 2.2 Token inventory and guardrails

The existing stylesheet already defines the following base tokens. Treat them as the source of truth until a deliberate design review changes them.

| Token | Current value | Intended use |
|---|---|---|
| `--bg` | `#050505` | Main application background |
| `--line` | `#282828` | Dividers and subtle borders |
| `--muted` | `#929292` | Secondary labels |
| `--text` | `#f5f5f5` | Primary text |
| `--lime` | `#b7f000` | Primary accent |

Current surface language includes `#0b0b0b`–`#141414` panels, 1px low-contrast borders, and approximately 14–22px radii depending on component importance. The camera screen is intentionally full-bleed black. Keep the system consistent rather than adding one-off values.

Typography guardrails:
- Use the existing native system font stack for app UI.
- Reserve large display type for the one primary heading on a screen.
- Keep metadata small but readable; do not use tiny text for essential nutrition or error information.
- Use tabular numerals for calories, weights and macros.
- Avoid adding Inter/DM Mono imports solely for isolated labels; current overrides contain legacy font references that should be reconciled during a future CSS cleanup, not expanded.

### 2.3 Liquid Glass/material behavior

The current product uses restrained translucent blur in the sticky header and bottom navigation, not a full Liquid Glass system. Keep it restrained:
- Use translucent dark surfaces with backdrop blur only for floating or sticky navigation layers.
- Maintain an opaque fallback background for browsers without backdrop-filter.
- Add a fine edge/border to distinguish the surface from the camera image.
- Keep text contrast stable over bright camera footage; use a dark gradient or local backing surface behind critical labels.
- Do not apply blur to the food image, result data, or primary action labels.
- Respect reduced-motion preferences and avoid animated glass reflections.

Do not label the current implementation as a complete Liquid Glass design system; this section is the target behavior for a controlled refinement.

## 3. Screen and interaction specifications

### 3.1 First launch and camera permission

Expected sequence:
1. Open directly to the camera permission screen.
2. Explain the purpose in one short sentence.
3. Primary action: Enable camera.
4. Secondary action: Choose a photo instead.
5. Keep the estimate disclaimer visible but subordinate.

Acceptance:
- Permission is requested only after the user's explicit tap.
- A denied permission produces a readable explanation and retry guidance without crashing or unmounting the application.
- An unavailable camera offers the photo-library path.
- The app does not repeatedly prompt without user action.
- The permission screen fits short iPhone viewports and safe-area insets.

### 3.2 Live camera and capture

The existing three-second hold interaction is intentional. Preserve it unless a usability test demonstrates a better alternative.
- Keep the capture target centered and large enough for touch.
- Keep the hold-progress indicator visually tied to the capture control.
- Cancel the hold on pointer release, pointer cancellation, pointer leave, blur and app backgrounding.
- Keep the photo-library fallback visible and reachable.
- Ensure the video preview uses the available viewport without covering controls.
- Do not imply that a photo has been captured until the capture operation succeeds.

### 3.3 Analysis/loading state

The current indeterminate loader is the correct baseline. Do not add fake percentages, stage completion, estimated time remaining, or claims that a model is “thinking” at a particular stage unless the server actually exposes those stages.
- Show one concise status message.
- Keep cancellation available while a request is active.
- Preserve the selected photo after retryable failures.
- Prevent duplicate submissions.
- Avoid layout jumps between the selected-photo and loading states.

### 3.4 Results and nutrition review

Information hierarchy:
1. Meal calorie total.
2. Protein, carbohydrate and fat totals.
3. Food breakdown by item.
4. Estimated weight and editable controls.
5. Reference source / AI estimate distinction.
6. Assumptions, uncertainty and plausibility warnings.
7. Save and retake actions.

Requirements:
- Never label a visual estimate as measured or exact.
- Keep the word “estimated” adjacent to portion weight.
- Preserve source labels on individual items.
- Do not hide a macro warning behind color alone.
- Keep the save action visually primary and retake secondary.
- Confirm save only after IndexedDB transaction completion.
- Make edit controls usable at narrow widths without horizontal scrolling.

### 3.5 History and profile

- History must clearly say that records are stored on this device.
- Empty history should explain the next useful action without fabricating sample meals.
- Profile should describe local preferences only.
- Do not show cloud sync, account, backup or cross-device claims until implemented.
- Preserve saved historical values; do not imply they are automatically recalculated after model changes.

## 4. Responsive and accessibility rules

Viewport review targets: 320, 360, 375, 390, 393, 414 and 430 CSS pixels. The existing stylesheet has a narrow-layout rule at 360px; the additional widths still need visual acceptance.

Check:
- No horizontal overflow at any target width.
- Safe-area top and bottom spacing on camera and navigation screens.
- Primary actions remain visible above the home indicator.
- Nutrition numbers do not clip or wrap unpredictably.
- Touch targets are comfortably tappable (target 44×44 CSS px where practical).
- Every input has an accessible name.
- Focus is visible for keyboard navigation.
- Status and error messages are announced through appropriate live regions.
- Color is not the only signal for success, warning or error.
- Reduced-motion mode disables nonessential animation.
- Camera-denial and unavailable states remain understandable without relying on icons.

## 5. Error-state design rules

| Condition | User-facing behavior | Must not happen |
|---|---|---|
| Camera denied | Explain site/device permission steps; offer photo selection | Blank screen or automatic repeated prompt |
| Camera unavailable/ended | Explain retry or photo fallback | Stale live preview presented as active |
| Photo unsupported/too large | Explain accepted formats/size and how to recover | Silent discard |
| Analysis timeout/503 | State that analysis is temporarily unavailable; retain photo and allow retry | False success or lost photo |
| Invalid model response | Explain that results could not be validated; allow retry | Render partial/untrusted nutrition |
| No visible food | Explain that no clear food was identified; request a clearer photo | Invent a food item |
| Local storage unavailable | Explain that saving/history is unavailable on this device | Claim a meal was saved |
| Save failure | Keep the review state and allow another save attempt | Clear the current analysis |

Keep raw provider errors, stack traces, credentials and internal implementation details out of user-facing messages.

## 6. Motion and transition specification

- Use short, purposeful transitions only for state changes and navigation.
- Prefer opacity and small positional changes; avoid large spring effects on nutrition data.
- Keep capture feedback directly synchronized with actual hold progress.
- Keep loading indeterminate; do not animate invented progress.
- Respect `prefers-reduced-motion`.
- Avoid blocking interactions with decorative transitions.
- Ensure cancellation immediately stops the visible loading state and does not allow a late response to overwrite a newer state.

## 7. Component inventory and ownership

| Existing component/module | Responsibility | Design/QA focus |
|---|---|---|
| `CameraCapture.tsx` | Permission, live preview, capture, fallback | Permission denial, track end, hold cancellation, safe areas |
| `page.tsx` | Main app state, navigation, analysis and results | State transitions, duplicate actions, result hierarchy |
| `FoodAnnotationOverlay.tsx` | Valid model-provided food boxes | Image geometry, no fabricated boxes |
| `globals.css` | Main visual system and responsive behavior | Token consistency, overflow, contrast, reduced motion |
| `overrides.css` | Legacy/temporary style overrides | Resolve token mismatch before expanding |
| `api/analyze/route.ts` | Server-side analysis contract | Do not change as a design-only task |
| `lib/db.ts` | Device-local meal persistence | Honest local-storage messaging and save confirmation |

Avoid duplicating existing components or introducing parallel styling systems. Jessica owns specifications and visual QA; Joseph owns implementation changes and technical regression.

## 8. Twenty-task execution register

| # | Task | Outcome in this pass | Evidence / remaining work |
|---:|---|---|---|
| 1 | Typography audit | Specified | Existing native stack retained; visual viewport review remains |
| 2 | Liquid Glass specification | Specified | Current blur surfaces documented; full treatment is a target, not claimed complete |
| 3 | Spacing system | Specified | Existing dimensions inventoried; consolidate tokens during implementation |
| 4 | Color system | Specified | Existing five root tokens recorded; semantic state colors documented |
| 5 | Responsive audit | Test matrix specified | Physical/browser viewport sweep remains |
| 6 | Camera flow | Specified against current component | Physical iPhone permission/capture test remains |
| 7 | Loading experience | Specified against current indeterminate loader | Live request/cancel visual test remains |
| 8 | Results layout | Specified against current result screen | Visual QA at target widths remains |
| 9 | Error states | Specified | Failure-path visual/interaction acceptance remains |
| 10 | Navigation audit | Specified | Current Today/Scan/History/Profile model documented; device usability check remains |
| 11 | Screen consistency audit | Baseline inventoried | Full screenshot-based visual sweep remains |
| 12 | Reusable UI standards | Component inventory and guardrails documented | Extract shared components only when implementation evidence supports it |
| 13 | Motion specification | Specified | Browser/device motion acceptance remains |
| 14 | Accessibility audit | Acceptance checklist specified | Screen-reader and keyboard verification remains |
| 15 | Design-to-engineering handoff | This document | Joseph to review before implementation |
| 16 | First-time onboarding | Specified as permission-first flow | No extra onboarding screen recommended for current camera-first objective |
| 17 | Meal history | Specified | Device-local behavior must remain explicit |
| 18 | Daily nutrition progress | Deferred by product decision | No daily targets or user goals are currently defined; do not invent them |
| 19 | Empty states | Specified | Validate after visual assets and final copy are approved |
| 20 | Visual/functional QA checklist | Included below | Execution requires deployed build and supported devices |

**Important:** “Specified” means the design decision and acceptance criteria are documented. It does not mean the corresponding UI code has been changed or the test has passed.

## 9. QA acceptance checklist

### Automated / browser
- [ ] Production homepage returns HTTP 200.
- [ ] Camera-first shell mounts without page errors.
- [ ] iPhone-sized WebKit launch proxy passes.
- [ ] Camera denial leaves the application mounted and recoverable.
- [ ] Reload does not crash or lose the camera-first shell.
- [ ] No JS/CSS asset request failures.
- [ ] No horizontal overflow at all target widths.
- [ ] All automated tests pass.
- [ ] TypeScript check passes.
- [ ] Production build passes.

### Real iPhone Safari
- [ ] First launch displays camera permission screen.
- [ ] Camera permission prompt occurs only after tap.
- [ ] Allow path displays rear-camera preview.
- [ ] Deny path displays recovery copy and photo-library fallback.
- [ ] Hold capture works and cancels correctly.
- [ ] App background/foreground does not leave a dead stream.
- [ ] Photo selection, retake and upload work.
- [ ] Analysis success and retryable failure preserve the correct photo/state.
- [ ] Result editing recalculates totals correctly.
- [ ] Save is confirmed only after transaction completion.
- [ ] History survives reload on the same device.
- [ ] Safe-area and keyboard behavior are acceptable.

### Product/security acceptance
- [ ] No secrets or provider payloads appear in browser output.
- [ ] User-facing copy does not overstate photo-derived certainty.
- [ ] AI estimates and USDA references are distinguishable.
- [ ] Device-local storage is not described as cloud storage.
- [ ] No generated demo data is mixed with real user data.
- [ ] Authentication and durable quota gaps remain explicit release decisions.

## 10. Handoff and next actions

1. Jessica reviews this specification against the approved visual reference package when available.
2. Jessica supplies final design assets and exact visual deltas when generation is available; no placeholder asset should be invented.
3. Joseph maps each approved delta to the smallest existing component or stylesheet change.
4. Joseph implements on a feature branch and opens a pull request; do not replace working camera, analysis or persistence components.
5. CI, deployed preview, real photo-analysis POST and physical iPhone acceptance must be recorded separately.
6. Merge only after required checks and named QA acceptance. A READY deployment alone is not proof that camera capture and live AI analysis work end-to-end.

## 11. Known design debt / decisions to resolve

- Reconcile legacy `overrides.css` references (`--white`, `--accent`, DM Mono) with the active root token system before extending those selectors.
- Decide whether the three-second hold gesture remains the preferred capture interaction after usability testing.
- Define daily targets only after product requirements establish how targets are selected and edited.
- Decide whether the app needs account identity/cloud sync; do not imply it exists today.
- Define an explicit USDA configuration policy before representing the product as reference-backed nutrition.
- Keep the camera-first permission path as the default until a deliberate product decision changes it.

---
This document is a design and QA handoff, not proof of implementation or test completion.
