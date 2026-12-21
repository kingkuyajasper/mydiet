# MyDiet Engineering Hardening — 20-Task Execution Record

**Branch:** `engineering/hardening-20`  
**Base:** current `main`  
**Audit date:** 2026-12-21  
**Production:** PR #13 merged the hardening code into `main`; Vercel production deployment is READY. Production secret values were not changed.

This record separates code delivered from controls that require an approved identity/database architecture or physical-device testing.

## Results

| # | Work item | Result | Evidence / remaining boundary |
|---:|---|---|---|
| 1 | Repository architecture audit | Complete | Confirmed Next.js 16 / React 19 / Vercel, OpenAI Responses, optional USDA, browser IndexedDB. Reconciled stale Expo/Supabase/Gemini proposal in architecture and README. |
| 2 | Camera pipeline audit | Improved; device validation pending | Added ended-track recovery and capture retry reset. Existing camera permission, rear preview and hold-capture path preserved. Physical iPhone behavior not certified. |
| 3 | AI contract audit | Complete for current HTTP response | Server continues Zod validation; client now validates response shape, identifiers, finite nutrition values, confidence range and normalized boxes before rendering. |
| 4 | Nutrition calculation audit | Improved | Existing deterministic totals and 4/4/9 plausibility screen retained. Existing nutrition tests retained; USDA fallback and API contract now covered by additional tests. |
| 5 | Image annotation engine | Complete at helper/test level | Pins only originate from valid model-provided normalized boxes. The contain-fit coordinate mapper is now used by the visible results-screen annotation component; missing boxes remain unannotated. |
| 6 | Responsive layout | Improved; browser viewport validation pending | Added narrow iPhone rules at 360 px and below. A physical/browser visual sweep at 320/375/390/430 px remains required. |
| 7 | Loading-state infrastructure | Improved | Uses only an indeterminate loader during the active request; added user cancellation and removed language that suggested independently streamed analysis stages. |
| 8 | Error recovery | Improved | Added upload parsing errors, explicit timeouts, retryable/non-retryable response handling, request IDs and sanitized unexpected-error messages. |
| 9 | Persistence audit | Local storage hardened; cloud persistence blocked | IndexedDB transactions now close on completion/error/abort and surface unavailable/blocked states. This remains browser-local storage, not Supabase or cross-device sync. |
| 10 | Release automation | Complete at CI baseline | Used the repository's canonical GitHub Actions workflow; added an optional deployed HTTP smoke test. The branch no longer carries a duplicate CI workflow. |
| 11 | API security audit | Partial; production blocker remains | Added file signature checks, content-length guard, bounded per-instance rate limiter and sanitized errors. No authenticated user identity or distributed rate limiter exists. This is not production-grade abuse protection. |
| 12 | Image upload optimization | Improved | UI now displays and stores the same prepared/compressed image variant that is sent for analysis; API checks actual JPEG/PNG/WebP signatures in addition to MIME and size. |
| 13 | AI response validation | Complete for current contract | Zod validates model output on the server; a separate lightweight client guard rejects malformed returned analysis before state mutation. |
| 14 | USDA data verification | Tests added; production configuration blocked | Added tests for matching, nutrient scaling and safe fallback. Vercel shows `USDA_API_KEY` configured for Preview only; Production continues using AI estimates. No production environment change was made. |
| 15 | Duplicate submission protection | Complete at UI-instance level | Synchronous refs prevent duplicate analysis submission and duplicate save clicks from one mounted page. This does not replace server idempotency for authenticated users. |
| 16 | Network resilience | Improved | Client request can be cancelled and times out; server uses two bounded provider attempts with 20-second request timeouts, keeping retry budget below the Vercel 60-second function limit; and returns safe retry guidance. Photo remains selected on failure/cancellation. |
| 17 | Database integrity / Supabase | Blocked by missing foundation | No Supabase client dependency, URL/key configuration, migrations, authenticated identity, RLS policies or private storage integration exist in the current source. No project/credentials were guessed or created. |
| 18 | Performance optimization | Improved | Compressed image now supplies both preview and analysis; meal-history photos load lazily; image annotation geometry is validated and bounded. Full device profiling remains outstanding. |
| 19 | Observability | Improved baseline | Each analysis response carries an `x-request-id`; failures emit structured logs containing request ID and error type only. No photo, prompt, API key, authorization header or raw provider error is logged by the new failure handler. |
| 20 | End-to-end regression suite | Automated foundation complete; live-photo acceptance pending | Added unit tests for guards, contract, USDA and annotation mapping plus an optional deployed HTTP smoke test. Real camera capture → model POST → review → IndexedDB save/reload still requires iPhone and an actual photo. |

## New code and test assets

- `src/lib/request-guards.mjs` and declaration: file-signature checks, MIME consistency, bounded best-effort rate limiter and client key extraction.
- `src/lib/analysis-contract.mjs` and declaration: runtime client-side guard for the current analysis response.
- `src/lib/composition.mjs` and declaration: validated model-coordinate pins and contain-fit coordinate mapper, now consumed by `src/app/FoodAnnotationOverlay.tsx` in the actual results screen.
- `src/tests/request-guards.test.mjs`
- `src/tests/analysis-contract.test.mjs`
- `src/tests/composition.test.mjs`
- `src/tests/usda.test.mjs`
- `src/tests/smoke.test.mjs`
- Uses canonical `.github/workflows/ci.yml`; no duplicate workflow added.

Existing source updates:
- `src/app/api/analyze/route.ts`
- `src/app/page.tsx`
- `src/app/CameraCapture.tsx`
- `src/app/FoodAnnotationOverlay.tsx`
- `src/app/globals.css`
- `src/lib/composition.ts`
- `src/lib/db.ts`
- `src/lib/types.ts`
- `src/package.json`
- `src/.env.example`
- Current README, architecture, execution plan, recovery and source-control documentation are preserved from the latest `main` during rebase.

## Security boundary

The new request limiter is **per process / per Vercel function instance** and has no shared backing store. A caller may encounter another instance with a fresh counter. It is a burst-reduction measure, not authentication, not a durable quota, and not adequate by itself for unrestricted public access to a paid vision endpoint.

The required production sequence is:
1. Choose and implement an authenticated identity provider.
2. Require a verified user identity on analysis requests.
3. Add durable per-user and per-IP request quotas/cost controls.
4. Store meals and images in a user-owned backend with explicit ownership checks and RLS/private storage.
5. Test cross-user denial, quota enforcement, deletion and data export.
6. Re-run physical iPhone camera, capture, interruption, analysis, save and history tests.

## Data / provider boundary

- Current active vision route: OpenAI Responses API.
- USDA lookup: optional; missing credentials or upstream errors retain AI estimates and are reported as reference status.
- Vercel environment listing showed OPENAI_API_KEY on Production and Preview, USDA_API_KEY on Preview only, and Gemini variables which are not referenced by the current Next.js analysis route.
- No sensitive values were decrypted, copied to Git or changed for Production.

## Verification completed — 2026-12-21

- Engineering hardening PR #13 merged into `main` at merge commit `f03adf8c3ca514c688f29e287aeabb62b44d31dd`.
- Production Vercel deployment `dpl_79kcTug1WmVHVGbj5iH1oy6XEwmc` is READY on that merge commit.
- Vercel preview build for the hardening branch completed READY; Next.js compilation and TypeScript passed.
- Automated suite: 29 tests total; 28 passed, 0 failed, 1 optional deployed-URL smoke test skipped because `MYDIET_BASE_URL` was not supplied to CI.
- GitHub Actions canonical CI run #15 for the merge commit completed successfully, including locked dependency install, unit tests, TypeScript and production build.
- Live production HTTP checks: homepage HTTP 200; `/api/status` HTTP 200; `GET /api/analyze` HTTP 405 as expected for the POST-only endpoint.
- Production status: `aiConfigured=true`, model `gpt-4.1-mini`, `modelAvailable=true`; `nutritionReferenceConfigured=false`. USDA fallback tests pass, but USDA reference enrichment is not configured in the production runtime.
- No production secret/environment values were changed. The production code deployment occurred through the merged PR.

## Remaining release acceptance

- Physical iPhone permission, capture, early-release cancellation, track-ended recovery, real photo inference and save/reload.
- Live `POST /api/analyze` with a real meal photo and verification of the returned nutrition result; this was not executed by the HTTP GET smoke check.
- Authentication, durable distributed rate limiting, account ownership and Supabase/RLS remain release blockers, not completed tasks.
- Visual inspection at 320/375/390/430 px and screen-reader acceptance remain device/browser QA items.
