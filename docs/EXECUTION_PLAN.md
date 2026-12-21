# MyDiet / SPARTAN Execution Plan

Status: P0 repository/CI hardening complete; P1 design handoff is the active dependency.
Canonical repository: `kingkuyajasper/mydiet`
Canonical branch: `main`

## Team ownership

- **Product owner:** sets priorities, approves product/design decisions and authorizes production releases.
- **Engineering lead (Joseph):** owns repository integrity, architecture, API/backend integration, CI, reviews, deployment and engineering documentation.
- **Design lead (Jessica):** owns implementation-ready UI, motion assets, interaction contracts, responsive states and design QA handoff.
- **Independent QA:** owns acceptance/regression verification when a named reviewer is assigned and has access. No QA owner is assumed until confirmed.

Engineering owns moving approved design assets into the app. Product owner is not responsible for copying files, resolving branches or wiring components.

## Source-control workflow

1. `main` is the canonical source of truth.
2. All work starts from an up-to-date `main` feature branch.
3. Every change has one accountable owner, scope, acceptance criteria and dependencies.
4. Review the diff and run tests, type checks and production build before opening/updating a PR.
5. PRs target `main`; no direct commits to `main` for application changes.
6. Preview deployments are for review only. Production is promoted only after acceptance.
7. Keep the last known-good production deployment available for rollback.
8. Never commit secrets, customer data or unapproved design files.

## Current implementation baseline

The application is Next.js App Router / React / TypeScript in `src/`. It uses camera capture, OpenAI vision analysis, request guards, client response validation, model-coordinate annotation, deterministic nutrition calculations, optional USDA matching and browser IndexedDB persistence. It is not currently an Expo app, does not use Gemini as its active provider, and does not have Supabase-backed authentication or cloud meal storage.

## Delivery sequence

### P0 — Repository and CI hardening <complete>

- Confirmed `main`, application root `src/` and Vercel Git connection.
- Added and reviewed `src/package-lock.json` generated with Node.js 24 / npm 11.21.3.
- Canonical GitHub Actions workflow uses `npm ci`, unit tests, TypeScript and production build.
- Reconciled README, architecture, recovery and source-control documentation with the as-built application.
- Added a pull-request acceptance template.
- Merged engineering hardening through PR #13 and verified the Production deployment.

**Exit criteria:** clean `npm ci` install, CI checks green, current architecture documented, no secrets in Git.

### P1 — Design handoff (blocked on Jessica's delivery)

- Receive Jessica's complete v1.1 package, editable sources, previews, manifest and interaction contracts.
- Verify every M01–M12 asset, state, timing, cancellation and reduced-motion behavior.
- Resolve the M02 timing discrepancy against the actual source.
- Confirm M05 uses real model-provided coordinates; the engineering annotation mapper is now implemented.
- Verify M06 is an analysis loader, not the separate three-second camera capture control.

**Exit criteria:** complete source package and evidence; every asset maps to a real application state/event. Missing design assets are blockers, not grounds to fabricate replacements.

### P2 — Engineering design integration

- Map Jessica's approved design components onto the existing Next.js architecture.
- Preserve the existing camera, image preparation, API route, nutrition logic and persistence unless a reviewed change requires otherwise.
- Integrate one component at a time behind existing state and data contracts.
- Add component tests and responsive/accessibility checks.

**Exit criteria:** approved design integrated without duplicate camera, upload, analysis or persistence pipelines.

### P3 — Nutrition integrity

- Test ingredient-level schema validation, numeric bounds, total reconciliation and portion edits.
- Keep photo-derived weights explicitly approximate; never claim measured precision.
- Verify USDA match provenance and fallback behavior.
- Add fixtures for mixed dishes, sauces, occlusion, multiple portions and ambiguous foods.
- Report model/provider uncertainty rather than manufacturing confidence.

**Exit criteria:** deterministic totals, visible assumptions and uncertainty, traceable reference matches, and no fabricated weights.

### P4 — Persistence and provider architecture decision

- Decide whether account-based cloud sync is required now.
- If approved, design Supabase Auth, schema, RLS, private storage, migration and rollback before implementation.
- Decide any vision-provider change separately; current code uses OpenAI.
- Keep credentials server-side and verify provider availability through real requests.

**Exit criteria:** approved architecture decision and security tests; no parallel or half-migrated persistence path.

### P5 — End-to-end QA

- Test permission granted/denied, camera unavailable, photo-library fallback, capture hold/cancel, duplicate prevention, background interruption and retry.
- Test image upload, analysis success/failure/timeout, schema rejection, USDA match/no-match/unavailable, portion editing, macro totals and save/history.
- Test iPhone Safari viewport, touch and lifecycle behavior on a physical device.
- Record test image provenance, outputs, latency and failures without exposing private data.

**Exit criteria:** automated checks pass and physical-device acceptance is signed off by a named reviewer.

### P6 — Release readiness

- Verify production environment variable names and scopes without disclosing values.
- Confirm the deployment was built from the approved `main` commit.
- Inspect runtime logs and errors; smoke-test homepage and API.
- Record deployment URL, commit SHA, test report and rollback target.

**Exit criteria:** product owner authorizes release after evidence is attached. A READY preview is not a production acceptance result.

## Task definition of done

Each task must have one owner, explicit dependencies, acceptance criteria and evidence. A feature is not done because a screenshot looks correct or a build compiles. It must pass the relevant tests, preserve existing behavior, handle failure states, protect secrets and document any remaining limitation.
