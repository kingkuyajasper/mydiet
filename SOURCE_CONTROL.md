# SPARTAN / MyDiet Source Control and Recovery Rules

## Source of truth

- `kingkuyajasper/mydiet` is the canonical repository.
- `main` is the canonical integration branch.
- Vercel builds and hosts commit-based preview/production artifacts; it is not a substitute for source control.
- Every production change must be traceable to a reviewed Git commit.
- Feature branches are temporary workspaces, not competing sources of truth.

## Required workflow

1. Start each task from current `main`.
2. Create a named feature/fix branch; do not commit application changes directly to `main`.
3. Inspect existing architecture and components before editing. Preserve working behavior.
4. Make a focused change with tests and documentation as needed.
5. Run dependency installation, tests, TypeScript checks and production build.
6. Open a pull request into `main` with changed files, test evidence, preview URL and known limitations.
7. Merge only after review and acceptance criteria pass.
8. Verify Vercel deployed the intended commit. Do not confuse a READY preview with production.
9. Keep the previous known-good production deployment available for rollback.

## Ownership

- Product owner: priorities, product/design approval and production release authorization.
- Engineering lead: source integrity, implementation, CI, API/backend integration, reviews, deployments and technical documentation.
- Design lead: editable design assets, motion sources, previews, interaction contracts, responsive states and handoff QA.
- Independent QA: acceptance/regression testing when a named reviewer is assigned and has access.

The product owner is not responsible for moving files, resolving branches, wiring components or manually coordinating integration.

## Secrets and user data

- Never commit `.env`, API keys, service-role keys, access tokens, private keys, database passwords or production data.
- Commit only sanitized environment templates containing variable names and safe placeholders.
- Keep OpenAI and USDA credentials server-side in Vercel environment variables or an approved secret manager.
- If a secret is committed, rotate it; deleting it in a later commit is insufficient.

## Design handoff

Every design package must include editable source files, previews, manifest, dependency inventory, interaction contracts, responsive behavior, accessibility notes, error/cancellation states and reduced-motion behavior. Engineering integrates approved deliverables into the existing application; do not ship standalone prototypes as parallel app screens.

## Recovery procedure

- Recover from complete source snapshots and Git history, not compiled deployment output alone.
- Compare recovered source against the deployed application before merging.
- Never overwrite `main` with an incomplete or incompatible architecture.
- Mark unverified behavior and missing assets clearly.
- Do not claim complete recovery until the source is reproducible and all release gates pass.

## Current baseline

The application in `src/` is Next.js + OpenAI + optional USDA enrichment + browser IndexedDB. Supabase Auth/cloud persistence and Gemini are not currently implemented. Architecture documents must distinguish the current system from proposed future work.
