# MyDiet / SPARTAN Architecture

Status: Current implementation documented; future architecture decisions remain open.
Canonical repository: `kingkuyajasper/mydiet`
Canonical branch: `main`

## Product objective

SPARTAN is a camera-first meal logging application. A user captures or selects a meal photo, receives an AI-assisted identification of visible foods, reviews estimated portions and nutrition, corrects uncertain fields, and saves a meal.

A photograph is evidence for visible food identification and portion cues. It is not a scale. Never present a photo-derived weight as measured or exact.

## Current implementation (verified in repository)

- **Application:** Next.js App Router, React and TypeScript under `src/`.
- **Capture:** Browser camera component in `src/app/CameraCapture.tsx`; capture and library-selected images use the existing `/api/analyze` flow.
- **Analysis API:** `src/app/api/analyze/route.ts`, server-side OpenAI API integration. The configured model is selected by `OPENAI_MODEL`, defaulting to `gpt-4.1-mini`.
- **Status API:** `src/app/api/status/route.ts`.
- **Nutrition validation:** deterministic calculations and macro-consistency checks in `src/lib/nutrition-core.mjs`.
- **Nutrition reference enrichment:** optional USDA FoodData Central matching in `src/lib/usda.mjs`. Unmatched items remain labeled as AI estimates; a USDA match is not guaranteed.
- **Persistence:** browser IndexedDB in `src/lib/db.ts`. This is device/browser-local storage, not cloud synchronization.
- **Tests:** Node test runner under `src/tests/`.

The repository's `src/package.json` is the application package manifest. The project currently has no committed npm lockfile; dependency installation is therefore not yet fully reproducible.

## Current analysis flow

1. The user grants camera access through an explicit action or selects an image from the photo library.
2. The client passes the captured image into the existing photo preparation and `/api/analyze` path.
3. The server validates the request and invokes the configured OpenAI vision model using a server-side secret.
4. The response is validated against the shared analysis schema.
5. Nutrition calculations and macro-consistency checks run deterministically. Optional USDA enrichment may replace an estimate only when a sufficiently confident match with required nutrient data is available.
6. The user reviews and may adjust estimated portions and nutrition before saving.
7. Saved meals are stored in IndexedDB on the current browser/device.

## Explicitly not implemented / not verified

The following are future work, not current capabilities:

- Supabase Auth, PostgreSQL persistence, private object storage, RLS, or cross-device synchronization.
- Gemini as the active vision provider.
- An Expo / React Native mobile client.
- Guaranteed USDA matches for every food.
- Server-side account-linked meal history.
- Jessica's complete M01–M12 design and motion handoff.
- End-to-end physical iPhone acceptance testing of permission, capture, analysis, editing and persistence.

Do not describe proposed architecture as deployed functionality. Any provider or persistence migration requires a separate reviewed change with tests and rollback.

## Nutrition integrity requirements

- Never claim an ordinary photograph establishes an exact food weight.
- Label photo-derived quantities and nutrition as estimates.
- Preserve the distinction between model estimates, user edits, and reference-backed values.
- Retain USDA FDC identifiers, descriptions, match scores, nutrient values and serving basis when a match is used.
- Do not silently replace an unmatched item with an invented database reference.
- Surface uncertainty, weak matches, missing quantities and provider failures.
- Derive displayed totals from item-level values using deterministic calculations.
- Keep the 4/4/9 check as a plausibility check, not a replacement for food-specific nutrient data.
- Preserve historical meal values; do not silently recalculate saved records after prompt or reference changes.

## Security and reliability

- Keep provider and USDA keys server-side in Vercel environment variables.
- Never commit `.env`, API keys, service-role keys, access tokens or production data.
- Validate uploaded media type and size, structured model output and numeric ranges.
- Apply timeouts and bounded retries to external calls.
- Do not log secrets, authorization headers or unnecessary meal imagery.
- Provide explicit error, retry, cancellation and unavailable states.
- Never simulate analysis progress or success that the backend has not supplied.

## Architecture decision gate

The current supported baseline remains Next.js + OpenAI + optional USDA enrichment + IndexedDB. Before adopting Supabase or changing vision providers, document the product requirement, migration sequence, data model, security controls, rollback plan and acceptance tests. Do not scaffold a parallel Expo app or replace working components as part of routine UI integration.
