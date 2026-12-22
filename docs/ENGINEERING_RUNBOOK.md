# Engineering Runbook

## Source of truth

- Repository: kingkuyajasper/mydiet
- Release target: main (branch protection must be configured in GitHub settings)
- Application root: src/
- Framework: Next.js App Router
- Runtime: Node.js 24
- Package manager: npm with committed src/package-lock.json

Do not create a second application root or duplicate camera, analysis, nutrition, or persistence implementations.

## Work lifecycle

1. Read the current architecture and relevant component before editing.
2. Create a feature branch from the latest main.
3. Keep the change narrow; preserve existing public contracts unless the PR documents a migration.
4. Add or update tests for behavior changes.
5. Run from src/: npm ci, npm test, npx tsc --noEmit, and npm run build.
6. Open a PR with scope, changed files, test evidence, risks, and rollback notes.
7. Review the diff and CI result before merging.
8. Confirm the Vercel deployment commit SHA matches the intended merged main SHA.
9. Exercise the deployed app, including a real photo-analysis POST, before calling the release accepted.

## Ownership boundaries

| Area | Responsibility | Change boundary |
|---|---|---|
| Camera and capture | Capture UI | Preserve permission, stream lifecycle and recovery |
| Analysis API | Provider integration | Preserve validation, bounded retries and sanitized errors |
| Nutrition | Domain logic | Keep deterministic totals and estimate provenance |
| Persistence | IndexedDB | Preserve transaction semantics and local-only disclosure |
| UI design | Design integration | Consume documented contracts; do not duplicate backend logic |
| CI/release | Engineering | Require reproducible checks and deployment SHA verification |

## Definition of done

A task is complete only when its code/docs are committed, CI results are visible, and behavior is verified at the appropriate level. A plan, a local assertion, a green build, and a successful production scan are different evidence levels.

## Required engineering report

Every work cycle reports completed work, commit(s), tests passed, tests failed or not run, blockers, and next action. Never claim a commit, merge, test pass, deployment, or provider success without verified evidence.

## Emergency rollback

Identify the last known-good production deployment and source commit. Revert through a reviewed PR or redeploy the known-good deployment using the Vercel release process. Verify the rollback deployment and smoke checks. Do not rewrite shared branch history to repair an incident.
