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
- The `spartan` Vercel project is associated with GitHub repository `kingkuyajasper/mydiet`.
- The current source is linked to Vercel through Git commit metadata. Preview deployments are not proof that the current `main` commit is live in production.
- A production deployment for main commit `c14ca6f2dc578b901409ead30dddf59b5aafbf5e` reached READY. Later documentation/workflow-only main commits have queued production deployments; verify the latest deployment separately before describing it as live.
- The design-preparation preview reported successful build, TypeScript and 13 tests. This is not physical iPhone QA and does not make the design branch production-ready.

## Automated verification

- Canonical workflow: `.github/workflows/ci.yml`.
- The workflow runs Node.js 24, unit tests, TypeScript and the Next.js production build on pull requests and pushes to `main`.
- The baseline CI run passed 7 tests, TypeScript and production build.
- A pull-request acceptance template is available at `.github/pull_request_template.md`.

## Current gaps

- `src/package-lock.json` is not yet committed. The Vercel Hobby Sandbox quota is exhausted, so a temporary GitHub Actions workflow (`.github/workflows/generate-lockfile.yml`) is being used to generate the lockfile with Node 24/npm and publish it on an isolated branch for review. Remove this temporary workflow after the lockfile is merged.
- The canonical CI workflow currently uses `npm install`; change it to `npm ci` after the lockfile is committed and verified.
- `src/package.json` has no dedicated lint script.
- Persistence is local IndexedDB, not Supabase.
- Active analysis provider in current source is OpenAI, not Gemini.
- USDA enrichment is optional; unmatched foods remain AI estimates.
- No successful real-photo end-to-end request has been independently verified in this audit.
- Physical iPhone permission/capture/analysis/edit/save-history acceptance remains outstanding.
- Jessica's complete v1.1 M01–M12 editable motion/design package has not been verified as delivered.
- PR #4 is design-preparation/helper work, not Jessica's final visual package; it must not be represented as the completed handoff.
- Branch `engineering/hardening-20` contains additional validation, request-guard, cancellation and persistence hardening, but it diverges from current `main` and its draft PR #13 is not mergeable. Review and selectively port changes; do not merge the stale branch wholesale.

## Secrets

Never copy environment-variable values into Git, logs, chat or issue comments. Verify only variable names, scopes and whether runtime configuration is present. Keep all provider credentials server-side.

## Release gate

Do not promote a preview or merge an unreviewed design branch solely because its build is READY. Require a reproducible install, CI, tests, type check, production build, real photo-analysis verification, physical iPhone acceptance, security review and an explicit product-owner release approval.
