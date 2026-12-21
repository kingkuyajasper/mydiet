# SPARTAN / MyDiet Recovery Status

Last verified: 2026-12-21
Canonical repository: `kingkuyajasper/mydiet`
Canonical branch: `main`
Vercel project: `spartan`

## Current repository state

The earlier README-only recovery statement is stale. The current `main` branch contains the recovered Next.js application under `src/`, current architecture and execution documentation, a committed npm lockfile, engineering hardening modules and automated tests.

Verified source includes:
- `src/app/page.tsx`
- `src/app/CameraCapture.tsx`
- `src/app/FoodAnnotationOverlay.tsx`
- `src/app/globals.css`
- `src/app/api/analyze/route.ts`
- `src/app/api/status/route.ts`
- `src/lib/schema.ts`
- `src/lib/types.ts`
- `src/lib/nutrition-core.mjs`
- `src/lib/usda.mjs`
- `src/lib/request-guards.mjs`
- `src/lib/analysis-contract.mjs`
- `src/lib/composition.mjs`
- `src/lib/db.ts`
- `src/tests/`
- `src/package.json`
- `src/package-lock.json`

The application uses Next.js App Router, server-side OpenAI vision analysis, bounded request guards, client response validation, model-coordinate annotation, optional USDA enrichment, deterministic macro calculations and browser IndexedDB persistence.

## Source control and CI

- GitHub default branch is `main`.
- Vercel project `spartan` is Git-linked to `kingkuyajasper/mydiet`.
- `.github/workflows/ci.yml` is the canonical CI workflow.
- CI installs with `npm ci` using the committed Node 24/npm lockfile, then runs unit tests, TypeScript and the Next.js production build.
- The lockfile-generation workflow has been removed.
- The pull-request template is at `.github/pull_request_template.md`.
- Engineering hardening PR #13 is merged to `main` at commit `f03adf8c3ca514c688f29e287aeabb62b44d31dd`.

## Production verification

The automatic Vercel Production deployment for main commit `f03adf8c3ca514c688f29e287aeabb62b44d31dd` reached READY:
- Deployment: `dpl_79kcTug1WmVHVGbj5iH1oy6XEwmc`
- Alias: `https://spartan-kuya4.vercel.app`
- Homepage: HTTP 200; title `SPARTAN — Snap. Analyze. Nourish.`; camera-first permission screen present.
- `GET /api/status`: HTTP 200; `aiConfigured=true`, model `gpt-4.1-mini`, `modelAvailable=true`, `nutritionReferenceConfigured=false`.
- `GET /api/analyze`: HTTP 405, expected because analysis is POST-only.

This confirms deployment and basic routing, not successful photo analysis. A real photo POST and physical iPhone test remain outstanding.

## Current gaps

- Production and Preview both report `nutritionReferenceConfigured: false`; USDA-backed enrichment is not active. Foods remain AI estimates unless a configured reference match is available.
- No independently verified real photo-analysis POST has been completed.
- Physical iPhone permission/capture/analysis/edit/save-history acceptance remains outstanding.
- Jessica's complete v1.1 M01–M12 editable motion/design package has not been verified as delivered. PR #4 was design-preparation/helper work, not her final visual package.
- Independent QA actor Mary is not currently registered/available on the team board; the physical-device QA task remains unassigned pending a named reviewer.
- Persistence is local IndexedDB, not Supabase. Supabase Auth, PostgreSQL, RLS, private storage and cross-device sync are not implemented.
- The in-memory rate limiter is best-effort per Vercel function instance, not authentication or a durable distributed quota.
- `src/package.json` has no dedicated lint script.

## Secrets

Never copy environment-variable values into Git, logs, chat or issue comments. Verify only variable names, scopes and runtime configuration status. Keep all provider credentials server-side.

## Release gate

Do not claim full production acceptance solely because a deployment is READY. Require reproducible `npm ci`, green CI, real photo-analysis POST, physical iPhone acceptance, nutrition-reference configuration or an explicit AI-only product decision, security review and product-owner release approval.
