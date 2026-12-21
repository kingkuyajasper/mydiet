# MyDiet Architecture

Status: Proposed foundation
Repository: kingkuyajasper/mydiet
Branch: spartan/mydiet-foundation

## Product objective

MyDiet is a camera-first meal logging application. A user photographs or selects a meal, receives an AI-assisted identification of visible foods, reviews portion assumptions and nutrition matches, corrects uncertain fields, and saves a traceable meal record.

The photo is evidence for food identification and visible portion cues. It is not a reliable scale. The system must never present an exact food weight as measured from an ordinary photograph.

## Architecture

- **Mobile:** Expo + React Native + TypeScript, using Expo Router.
- **Backend:** Supabase Auth, PostgreSQL, private Storage, Row Level Security, and Edge Functions.
- **Vision:** Gemini Vision called only from a server-side Edge Function.
- **Nutrition reference:** USDA FoodData Central, with source identifiers and serving basis retained.
- **CI:** GitHub Actions for type checks, linting, tests, and build validation.

The client handles capture, upload, review, correction, and history. It does not hold Gemini or USDA secrets and does not calculate authoritative nutrient totals from unvalidated model prose.

## Meal analysis workflow

1. User captures a photo or selects one from the library.
2. Client validates file type and size, then uploads to a private user-scoped storage path.
3. Client requests analysis through an authenticated Edge Function.
4. Edge Function verifies the user and image ownership, then calls Gemini with a strict structured-output contract.
5. Vision response returns candidate foods, visible evidence, preparation cues, and portion descriptions or ranges only where supportable. It must mark ambiguity and abstain when uncertain.
6. Nutrition resolver maps each candidate to USDA FoodData Central records. Candidate matches and source identifiers are retained; weak matches are surfaced for user selection.
7. Deterministic server-side calculations derive nutrients from selected reference records and an explicit serving quantity/basis. Unknown quantities remain unknown or visibly estimated; no fabricated gram values.
8. Client presents a review screen showing food, quantity basis, confidence/uncertainty, source, and calculated nutrients.
9. User edits or confirms the analysis before saving the meal.
10. Saved records retain provenance and the analysis version so historical results are not silently rewritten.

## Core data model

- `profiles`: user preferences and app profile metadata.
- `meals`: owner, image path, meal timestamp, status, and analysis version.
- `meal_items`: food candidate/selected food, USDA reference, serving quantity and unit, estimation flag, nutrient snapshot, and provenance.
- `analysis_runs`: model/provider, prompt/schema version, structured output, warnings, timestamps, and processing status.

Use UUID primary keys, foreign keys, timestamps, and explicit ownership relationships. Store nutrient values with units and source/serving basis. Avoid storing unnecessary sensitive data.

## Security requirements

- Keep Gemini and USDA credentials in server-side secrets only.
- Require authenticated requests and verify ownership of every meal and storage object.
- Apply RLS to all user-owned tables.
- Use private storage with short-lived signed access where needed.
- Validate input size, MIME type, structured model output, and numeric ranges.
- Apply request throttling and cost controls.
- Do not log API keys, raw authorization headers, or unnecessary meal imagery.
- Do not expose service-role credentials to the mobile client.

## Reliability and integrity rules

- Never infer exact food weights from pixels.
- Clearly label model estimates, user-entered values, and database-derived values.
- Preserve source IDs, serving basis, units, model/prompt/schema version, and timestamps.
- Show uncertainty and unmatched foods instead of fabricating precision.
- Require user review before committing uncertain analysis.
- Keep calculations deterministic and testable.
- Do not silently recompute historical meals when reference data or prompts change.
- MyDiet provides nutrition information, not medical diagnosis or treatment advice.

## Initial API boundary

The first server endpoint should accept a meal identifier or owned image reference, not arbitrary untrusted storage paths. It returns a versioned analysis object with:
- `schema_version`
- `foods[]` candidate label and evidence
- `portion_estimate` with explicit unit, range, and estimation flag when available
- `nutrition_match_candidates[]` with USDA identifiers
- `warnings[]` and uncertainty reasons
- `status` for complete, needs_review, or unable_to_analyze

The mobile app must validate this response against a shared schema before rendering it.

## Architectural decision

Start with a modular monolith: one Expo client and a small set of Supabase Edge Functions. Avoid premature microservices, duplicated business logic, or client-side provider orchestration. Extract services only when measured scale or operational constraints justify it.
