# SPARTAN / MyDiet Recovery Status

Last verified: 2026-12-21
Canonical repository: `kingkuyajasper/mydiet`
Canonical branch: `main`
Vercel project: `spartan`

## Current repository state

The earlier README-only recovery statement is stale. The current `main` branch contains the recovered Next.js application under `src/`, project documentation under `docs/`, recovery/source-control notes, a committed npm lockfile and nutrition tests.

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
- `src/package-lock.json`

The app uses Next.js App Router, server-side OpenAI vision analysis, optional USDA FoodData Central enrichment, deterministic macro calculations and browser IndexedDB persistence.

## Source control and CI

- GitHub default branch is `main`.
- The Vercel `spartan` project is associated with GitHub repository `kingkuyajasper/mydiet`.
- `.github/workflows/ci.yml` is the canonical CI workflow.
- CI installs with `npm ci` using the committed Node 24/npm lockfile, then runs unit tests, TypeScript and the Next.js production build.
- A temporary lockfile-generation workflow was used once and is removed in this change.
- The pull-request template is at `.github/pull_request_template.md`.

The lockfile was generated on GitHub Actions with Node 24 / npm 11.21.3. This PR verifies that a clean `npm ci` install, tests, TypeScript and build all pass before the change is merged.

## Deployment observations

- The `spartan` Vercel project is Git-linked to this repository.
- The most recently inspected production deployment before the lockfile work was READY for main commit `c14ca6f2dc578b901409ead30dddf59b5aafbf5e`.
- Later workflow/documentation commits triggered queued production deployments. Verify the current main deployment separately; do not infer production readiness from a preview.
- A Vercel preview for the design-preparation PR reported successful build, TypeScript and 13 tests. This is not physical iPhone QA.

## Current gaps

- `src/package.json` has no dedicated lint script.
- Persistence is local IndexedDB, not Supabase.
- Active analysis provider in current source is OpenAI, not Gemini.
- USDA enrichment is optional; unmatched foods remain AI estimates.
- No successful real-photo end-to-end request has been independently verified in this audit.
- Physical iPhone permission/capture/analysis/edit/save-history acceptance remains outstanding.
- Jessica's complete v1.1 M01–M12 editable motion/design package has not been verified as delivered.
- PR #4 is design-preparation/helper work, not Jessica's final visual package; it must not be represented as the completed handoff.
- Draft PR #13 from `engineering/hardening-20` contains useful request guards, response validation, cancellation and IndexedDB improvements, but the branch diverges from main and its CI repeatedly fails TypeScript at `src/app/api/analyze/route.ts(141,5)`. Do not merge it wholesale. Review and selectively port fixes after correcting the type error and reconciling the retry budget with the 60-second function limit.

## Secrets

Never copy environment-variable values into Git, logs, chat or issue comments. Verify only variable names, scopes and whether runtime configuration is present. Keep all provider credentials server-side.

## Release gate

Do not promote a preview or merge an unreviewed design branch solely because its build is READY. Require reproducible `npm ci`, CI, tests, type check, production build, real photo-analysis verification, physical iPhone acceptance, security review and explicit product-owner release approval.
