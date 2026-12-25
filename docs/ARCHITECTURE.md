# MyDiet / SPARTAN Architecture

Status: Current implementation documented; future architecture decisions remain open.
Canonical repository: `kingkuyajasper/mydiet`
Canonical branch: `main`

## Product objective

SPARTAN is a camera-first meal logging application. A user captures or selects a meal photo, receives an AI-assisted identification of visible foods, reviews estimated portions and nutrition, corrects uncertain fields, and saves a meal.

A photograph is evidence for visible food identification and portion cues. It is not a scale. Never present a photo-derived weight as measured or exact.

## Native iPhone app

The [SwiftUI target](../ios/README.md) runs independently of the web deployment. The system camera and Photos picker feed a bounded preview. Foundation Models suggests visible foods on the device. No provider request or API key is used. The same review screen handles suggestions, manual entry, edits, and repeated meals. A user selects each bundled USDA reference and confirms each portion before saving.

The portable Swift package contains nutrition, catalog search, draft validation and the `MealHistory` actor. The actor serializes updates to `Application Support/mydiet-meals-v1.json` using atomic writes with complete file protection on iOS. Failed reads block replacement of the log. Meal snapshots include the selected reference, portion and nutrients. The log contains no photo data and has no sync with the web application.

## Current web implementation

- **Application:** Next.js App Router, React and TypeScript under `src/`.
- **Capture:** Browser camera component in `src/app/CameraCapture.tsx`; camera-track-ended recovery and hold-capture reset are implemented. Capture and photo-library images use the existing `/api/analyze` flow.
- **Analysis API:** `src/app/api/analyze/route.ts`, server-side OpenAI Responses API integration. The configured model is selected by `OPENAI_MODEL`, defaulting to `gpt-4.1-mini`.
- **Request guards:** `src/lib/request-guards.mjs` checks JPEG/PNG/WebP signatures, MIME consistency and request size, and provides a bounded best-effort in-memory rate limiter. The limiter is per Vercel function instance; it is not authentication or a durable distributed quota.
- **Response contract:** Server-side Zod validation is supplemented by `src/lib/analysis-contract.mjs` on the client before analysis state is updated.
- **Annotation:** `src/app/FoodAnnotationOverlay.tsx` uses only valid model-provided normalized bounding boxes. `src/lib/composition.mjs` maps boxes through object-fit contain letterboxing; missing/invalid boxes are not fabricated.
- **Status API:** `src/app/api/status/route.ts`.
- **Nutrition validation:** deterministic calculations and macro-consistency checks in `src/lib/nutrition-core.mjs`.
- **Nutrition reference enrichment:** optional USDA FoodData Central matching in `src/lib/usda.mjs`. Unmatched items remain labeled as AI estimates; a USDA match is not guaranteed. The current Production and Preview status endpoints report the nutrition reference as not configured.
- **Persistence:** browser IndexedDB in `src/lib/db.ts`, with transaction completion/error/abort handling. This is device/browser-local storage, not cloud synchronization.
- **Dependency management:** `src/package.json` and committed `src/package-lock.json`; use `npm ci`.
- **Tests:** Node test runner under `src/tests/`. Current hardening CI reports 28 passed, 0 failed and 1 optional deployed-URL smoke test skipped when `MYDIET_BASE_URL` is unset.

## Current analysis flow

1. The user grants camera access through an explicit action or selects an image from the photo library.
2. The client prepares/compresses the image; the same prepared image is used for preview and analysis.
3. The client sends the image to `/api/analyze`. The server checks request size, declared MIME and actual JPEG/PNG/WebP signature, assigns a request ID and applies a best-effort per-instance rate limit.
4. The server invokes the configured OpenAI vision model using a server-side secret, with two bounded provider attempts and 20-second request timeouts. It validates model output against the shared schema and returns sanitized errors with request IDs.
5. Deterministic nutrition calculations and macro-consistency checks run. Optional USDA enrichment may replace an estimate only when a sufficiently confident match with required nutrient data is available. Production currently reports USDA reference configuration as false, so production results remain AI estimates.
6. The client validates the returned response contract. Valid model-provided normalized boxes are mapped to the displayed image geometry; missing/invalid boxes are not invented.
7. The user reviews and may adjust estimated portions and nutrition before saving. Synchronous UI guards reduce duplicate analysis and save submissions.
8. Saved meals are stored in IndexedDB on the current browser/device.

## Explicitly not implemented / not verified

The following are future work, not current capabilities:

- Supabase Auth, PostgreSQL persistence, private object storage, RLS, authenticated user identity, durable quotas or cross-device synchronization.
- Gemini as the active vision provider.
- An Expo / React Native mobile client.
- Guaranteed USDA matches for every food; Production and Preview currently report the USDA reference as not configured.
- Server-side account-linked meal history.
- Jessica's complete M01–M12 design and motion handoff.
- A real photo-analysis POST independently verified against Production.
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
- Validate uploaded media type, size, actual file signature, structured model output and numeric ranges.
- Apply bounded provider timeouts/retries and sanitized error handling.
- The current in-memory rate limiter is best-effort per Vercel function instance. It is not a durable quota, user authentication or sufficient alone for unrestricted public access to a paid vision endpoint.
- Do not log secrets, authorization headers, prompts or unnecessary meal imagery.
- Provide explicit error, retry, cancellation and unavailable states.
- Never simulate analysis progress or success that the backend has not supplied.

## Architecture decision gate

The current supported baseline remains Next.js + OpenAI + optional USDA enrichment + IndexedDB. Before adopting Supabase or changing vision providers, document the product requirement, migration sequence, data model, security controls, rollback plan and acceptance tests. Do not scaffold a parallel Expo app or replace working components as part of routine UI integration.
