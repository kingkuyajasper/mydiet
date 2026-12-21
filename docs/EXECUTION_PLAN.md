# MyDiet Execution Plan

Status: Initial implementation sequence
Canonical repository: kingkuyajasper/mydiet

## Delivery sequence

### P0 — Repository and environment baseline
- Confirm repository ownership, branch protections, current tree, and available secrets without exposing secret values.
- Establish package manager, Node/runtime version, formatting, linting, TypeScript, and test conventions.
- Add contribution guidance and environment-variable templates containing names only.
- Define shared schemas and acceptance criteria before implementing AI calls.

**Exit criteria:** reproducible local setup, clean baseline checks, documented environment contract, no secrets in Git.

### P1 — Mobile application shell
- Scaffold Expo + React Native + TypeScript + Expo Router.
- Implement camera-first home screen, camera permission states, image picker fallback, capture preview, and upload progress/error states.
- Add shared UI primitives and navigation without coupling screens to AI providers.

**Exit criteria:** app launches on iOS; camera and library selection work; invalid media and permission denial are handled.

### P2 — Supabase foundation
- Add schema migrations for profiles, meals, meal_items, and analysis_runs.
- Add RLS policies and private storage rules.
- Implement authenticated upload and ownership-checked meal creation.
- Add integration tests for cross-user access denial.

**Exit criteria:** users can securely create and retrieve only their own meal records and images.

### P3 — Vision analysis
- Add a server-side Gemini Edge Function.
- Use a versioned structured-output schema and strict validation.
- Return candidate foods, visual evidence, ambiguity, and portion cues without claiming exact weights from photographs.
- Add timeout, retry, rate-limit, and provider-failure behavior.

**Exit criteria:** valid structured output or explicit abstention; no provider secret in client bundle; malformed output rejected.

### P4 — Nutrition resolution
- Integrate USDA FoodData Central through the server.
- Resolve food candidates to source records and expose match alternatives.
- Calculate nutrient totals deterministically from selected records and explicit serving basis.
- Preserve source IDs, units, and provenance.

**Exit criteria:** calculations have unit tests; unresolved foods remain unresolved rather than receiving invented values.

### P5 — Review and save
- Build editable food/portion review UI.
- Visually distinguish model estimates, user corrections, and reference-derived nutrition.
- Save only after user confirmation and retain analysis version/provenance.

**Exit criteria:** user can correct candidates and quantities before saving; saved result is reproducible from stored inputs.

### P6 — History and quality
- Add meal history and detail views.
- Build evaluation fixtures covering mixed dishes, occlusion, sauces, multiple portions, and visually ambiguous foods.
- Benchmark identification, portion-estimation calibration, nutrition matching, latency, and failure rates.
- Add regression tests for critical integrity rules.

**Exit criteria:** measured quality report with known limitations; no unsupported precision; critical tests pass.

### P7 — Release readiness
- Verify privacy/security posture, cost controls, crash/error handling, accessibility, and iOS build.
- Document deployment, rollback, incident handling, and data deletion.
- Run end-to-end smoke tests on supported devices.

**Exit criteria:** release checklist signed off; no critical security or data-integrity defects.

## Issue breakdown

| ID | Work item | Depends on |
|---|---|---|
| MD-001 | Repo conventions, CI, env contract | P0 |
| MD-002 | Expo app shell and navigation | MD-001 |
| MD-003 | Camera, picker, preview, upload UX | MD-002 |
| MD-004 | Supabase schema, RLS, private storage | MD-001 |
| MD-005 | Authenticated meal upload API | MD-004 |
| MD-006 | Gemini structured vision function | MD-005 |
| MD-007 | USDA lookup and deterministic nutrient engine | MD-006 |
| MD-008 | Review, correction, and save flow | MD-007 |
| MD-009 | History and quality benchmark suite | MD-008 |
| MD-010 | Release hardening and deployment runbook | MD-009 |

## Definition of done

A feature is not complete merely because the UI renders. It must include:
- typed inputs and outputs with validation;
- appropriate unit/integration tests;
- loading, empty, permission-denied, and failure states;
- secure handling of user data and secrets;
- traceable sources and uncertainty where nutrition claims are shown;
- no regressions in existing behavior;
- documented setup and verification steps.

## Critical product acceptance rules

1. A photograph never becomes an exact measured weight by assumption.
2. Every nutrition total has an explicit serving quantity and reference basis.
3. Uncertain visual identification and weak database matches are surfaced.
4. User corrections are preserved and distinguishable from model suggestions.
5. Historical records are not silently rewritten by later model or data changes.
6. No API secret is committed or bundled into the mobile app.
