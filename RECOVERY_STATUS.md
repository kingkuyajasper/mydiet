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
