# SPARTAN / MyDiet Recovery Status

Last verified: 2026-12-21
Canonical repository: `kingkuyajasper/mydiet`
Canonical branch: `main`
Vercel project: `spartan`

## Current repository state

The earlier README-only recovery statement is stale. The current `main` branch contains a recovered Next.js application under `src/`, project documentation under `docs/`, recovery/source-control notes, and nutrition tests.

Verified source files include:
- `src/app/page.tsx`
- `src/app/CameraCapture.tsx`
- `src/app/globals.css`
- `src/app/api/analyze/route.ts`
- `src/app/api/status/route.ts`
- `src/lib/schema.ts`
- `src/lib/types.ts`
- `src/lib/nutrition-core.mjs`
- `src/lib/usda.mjs`
- `src/lib/db.ts`
- `src/tests/nutrition.test.mjs`
- `src/package.json`

The app uses Next.js App Router, server-side OpenAI vision analysis, optional USDA FoodData Central enrichment, deterministic macro calculations, and browser IndexedDB persistence.

## Current branch and deployment observations

- GitHub default branch is `main`.
- The `spartan` Vercel project is associated with GitHub repository `kingkuyajasper/mydiet`; the most recently inspected deployment was sourced from `design/mydiet-m01-m06`, commit `35f5fe3ff33d641880d3ba9e3a97fc56a456b50f`.
- That deployment is READY but is a preview deployment (`target: null`), not proof that the current `main` commit is live in production.
- Vercel project details reported `live: false`; production status and custom-domain behavior must be verified separately.
- A Vercel preview for the design-preparation PR reported successful build, TypeScript and 13 tests. This is not physical iPhone QA and does not make the PR production-ready.

## Current gaps

- No committed npm lockfile was found in `src/`.
- No `.github/workflows/` CI workflow was found at the repository root.
- `src/package.json` has test/build scripts but no dedicated lint script.
- Persistence is local IndexedDB, not Supabase.
- Active analysis provider in current source is OpenAI, not Gemini.
- USDA enrichment is optional; unmatched foods remain AI estimates.
- No successful real-photo end-to-end request has been independently verified in this audit.
- Physical iPhone permission/capture/analysis/edit/save-history acceptance remains outstanding.
- Jessica's complete v1.1 M01–M12 editable motion/design package has not been verified as delivered.
- PR #4 is design-preparation/helper work, not Jessica's final visual package; it remains a draft and must not be represented as the completed handoff.

## Secrets

Never copy environment-variable values into Git, logs, chat or issue comments. Verify only variable names, scopes and whether runtime configuration is present. Keep all provider credentials server-side.

## Release gate

Do not promote a preview or merge an unreviewed design branch solely because its build is READY. Require a reproducible install, CI, tests, type check, production build, real photo-analysis verification, physical iPhone acceptance, security review and an explicit product-owner release approval.
