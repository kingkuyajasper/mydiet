# MyDiet Recovery Status — 2026-12-21

## Canonical repository and branch
- Repository: `kingkuyajasper/mydiet`
- Recovery branch: `source-recovery`
- Vercel project: `spartan`
- Vercel preview deployment: `spartan-8exocso8c-kuya4.vercel.app`
- Preview deployment ID: `dpl_C2rnM7oEUSQmEfSGiMCKpqEwdr1R`
- Source commit deployed: `4dc35fdf4a92d4d4fe4122e464be2b267bfe720c`

## Restored source
- Main mobile application: `src/app/page.tsx`
- Main stylesheet recovered from deployed CSS bundle: `src/app/globals.css`
- Gemini analysis endpoint: `src/app/api/analyze/route.ts`
- Status endpoint: `src/app/api/status/route.ts`
- App layout, styling overrides, database helper, nutrition calculations, schema, types, tests, Next config, package and TypeScript config.
- The UI supports Today, Scan, Results, History and Profile; local IndexedDB meal persistence; editable estimated food weights; and item-level macro totals.

## Verification
- Vercel production build completed successfully.
- Nutrition unit tests: 3 passed, 0 failed.
- Preview homepage returned HTTP 200 and rendered the MyDiet application.
- `/api/status` returned HTTP 200 and reported `aiConfigured: true`, model `gemini-3.8-flash`.
- `/api/analyze` returned HTTP 405 to GET, as expected for the POST-only upload endpoint.
- A real photo-analysis POST has not yet been exercised through the available deployment inspection interface. Do not claim Gemini inference is end-to-end verified until a photo POST succeeds.

## Environment
- Vercel masks sensitive values in environment listings; a blank displayed value does not prove the secret is empty.
- Status endpoint confirms a non-empty `GEMINI_API_KEY` is present in the preview runtime.
- `USDA_API_KEY` is not configured. The current API implementation uses Gemini estimates and does not require USDA lookup.
- No secret values are stored in Git.

## Deployment safety
- This is a preview deployment from `source-recovery`, not production.
- Do not promote to production until a real photo analysis succeeds and the returned items, portions, macros, uncertainties and save flow are checked on iPhone.
- Keep production deployment available for rollback.

## Camera-first implementation checkpoint — 2026-12-21

- Feature branch: `feat/camera-first-capture`.
- Added `src/app/CameraCapture.tsx` for explicit permission initiation, rear-camera preview, three-second hold capture, cancellation, keyboard access, app-background interruption handling, and photo-library fallback.
- Updated `src/app/page.tsx` to open into camera permission first and to route captured photos through the existing photo preparation and `/api/analyze` flow.
- Updated `src/app/globals.css` with full-screen camera-first styling and the blank white capture control.
- The separate `camera-hold-control.html` Library source was inspected and its 76 px blank button / 112×2 px progress / 3,000 ms hold contract was ported. This capture control is not the M06 analysis-activity animation.
- Jessica-authored M06 analysis-loader source and her complete v1.1 package were not found in the repository or Library search. Do not represent the capture-hold control or the Engineering-owned interim baseline as Jessica's M06 deliverable.
- Vercel preview build for commit `7554243f2e0aefac57c51c2544b4710d89f2cd65` compiled successfully; TypeScript passed; nutrition tests: 3 passed, 0 failed.
- The preview status check initially reported `missing-key` because `OPENAI_API_KEY` was scoped to Production only. Its existing encrypted environment entry has now been extended to Preview without reading or changing its value. A fresh preview deployment is required to load the Preview target.
- Production `/api/status` returned HTTP 200 with `aiConfigured: true` and `modelAvailable: true` for `gpt-4.1-mini`.
- iPhone camera permission, physical capture, hold/cancel behavior, and a real photo-analysis POST remain unverified until tested on a device. Do not promote this branch to production before those checks and the loading-indicator asset review.
