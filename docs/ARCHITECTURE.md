# MyDiet / SPARTAN Architecture

Status: Current implementation documented; future architecture decisions remain open.
Canonical repository: `kingkuyajasper/mydiet`
Canonical branch: `main`

## Product objective

SPARTAN is a camera-first meal logging application. A user captures or selects a meal photo, receives an AI-assisted identification of visible foods, reviews estimated portions and nutrition, corrects uncertain fields, and saves a meal.

A photograph is evidence for visible food identification and portion cues. It is not a scale. Never present a photo-derived weight as measured or exact.

## Current implementation (verified in repository)

- **Application:** Next.js App Router, React and TypeScript under `src/`.
- **Capture:** Browser camera component in `src/app/CameraCapture.tsx`; camera-track-ended recovery and hold-capture reset are implemented. Capture and photo-library images use the existing `/api/analyze` flow.
- **Analysis API:** `src/app/api/analyze/route.ts`, server-side OpenAI Responses API primary with Gemini GenerateContent fallback. Models are selected by `OPENAI_MODEL` (default `gpt-4.1-mini`) and `GEMINI_MODEL` (default `gemini-3.8-flash`). Both provider outputs pass the same server-side Zod schema before use.
- **Request guards:** `src/lib/request-guards.mjs` checks JPEG/PNG/WebP signatures, MIME consistency and request size, and provides a bounded best-effort in-memory rate limiter. The limiter is per application process instance; it is not authentication or a durable distributed quota.
- **Response contract:** Server-side Zod validation is supplemented by `src/lib/analysis-contract.mjs` on the client before analysis state is updated.
- **Annotation:** `src/app/FoodAnnotationOverlay.tsx` uses only valid model-provided normalized bounding boxes. `src/lib/composition.mjs` maps boxes through object-fit contain letterboxing; missing/invalid boxes are not fabricated.
- **Status API:** `src/app/api/status/route.ts`, which performs bounded 1x1-image inference probes against each configured provider and returns only safe availability categories, model identifiers and timings. It never returns API credentials.
- **Nutrition validation:** deterministic calculations and macro-consistency checks in `src/lib/nutrition-core.mjs`.
- **Nutrition reference enrichment:** optional USDA FoodData Central matching in `src/lib/usda.mjs`. Unmatched items remain labeled as AI estimates; a USDA match is not guaranteed. The deployed status endpoint must be checked to determine whether the nutrition reference is configured.
- **Persistence:** browser IndexedDB in `src/lib/db.ts`, with transaction completion/error/abort handling. This is device/browser-local storage, not cloud synchronization.
- **Dependency management:** `src/package.json` and committed `src/package-lock.json`; use `npm ci`.
- **Tests:** Node test runner under `src/tests/`. Current hardening CI reports 28 passed, 0 failed and 1 optional deployed-URL smoke test skipped when `MYDIET_BASE_URL` is unset.

## Current analysis flow

1. The user grants camera access through an explicit action or selects an image from the photo library.
2. The client prepares/compresses the image; the same prepared image is used for preview and analysis.
3. The client sends the image to `/api/analyze`. The server checks request size, declared MIME and actual JPEG/PNG/WebP signature, assigns a request ID and applies a best-effort per-instance rate limit.
4. The server calls OpenAI first and makes up to two bounded attempts for transient failures. If OpenAI is unavailable, rate-limited, misconfigured or returns invalid structured output, it tries Gemini using the same image and prompt. Each provider attempt has a 12-second timeout. Both outputs are parsed and validated against the same schema before continuing. Safe structured events record provider, model, category, HTTP status, attempt and duration without logging credentials, prompts or images.
5. Deterministic nutrition calculations and macro-consistency checks run. Optional USDA enrichment may replace an estimate only when a sufficiently confident match with required nutrient data is available. The deployed service's status endpoint must be checked before claiming USDA reference configuration; without a successful reference match, results remain AI estimates.
6. The client validates the returned response contract. Valid model-provided normalized boxes are mapped to the displayed image geometry; missing/invalid boxes are not invented.
7. The user reviews and may adjust estimated portions and nutrition before saving. Synchronous UI guards reduce duplicate analysis and save submissions.
8. Saved meals are stored in IndexedDB on the current browser/device.

## Explicitly not implemented / not verified

The following are future work, not current capabilities:

- Supabase Auth, PostgreSQL persistence, private object storage, RLS, authenticated user identity, durable quotas or cross-device synchronization.
- Fully guaranteed provider availability; inference probes indicate current provider readiness, not future request success.
- An Expo / React Native mobile client.
- Guaranteed USDA matches for every food; The deployed status endpoint must be checked for current USDA reference configuration.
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

- Keep OpenAI, Gemini and USDA keys server-side in the Render service environment. The `/api/status` endpoint performs a small text-plus-image inference probe for each configured vision provider and returns no secrets.
- Never commit `.env`, API keys, service-role keys, access tokens or production data.
- Validate uploaded media type, size, actual file signature, structured model output and numeric ranges.
- Apply bounded provider timeouts/retries and sanitized error handling.
- The current in-memory rate limiter is best-effort per application process instance. It is not a durable quota, user authentication or sufficient alone for unrestricted public access to a paid vision endpoint.
- Do not log secrets, authorization headers, prompts or unnecessary meal imagery.
- Provide explicit error, retry, cancellation and unavailable states.
- Never simulate analysis progress or success that the backend has not supplied.

## Architecture decision gate

The current supported baseline is Next.js + OpenAI primary / Gemini fallback + optional USDA enrichment + IndexedDB. Before adopting Supabase or changing vision providers, document the product requirement, migration sequence, data model, security controls, rollback plan and acceptance tests. Do not scaffold a parallel Expo app or replace working components as part of routine UI integration.
