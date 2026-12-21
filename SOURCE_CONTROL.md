# MyDiet Source Control and Recovery Rules

## Source of truth

- The Git repository is the canonical source of truth.
- Vercel is the build, preview, and production deployment target only.
- Production deployments are release artifacts, not the only copy of source code.
- No production change is considered complete until its source is committed to Git and the commit is recorded.

## Required workflow

1. Work on a feature or fix branch.
2. Review the diff and run the project build and relevant tests.
3. Commit the change with a descriptive message.
4. Open a pull request into `main`; review before merge.
5. Deploy from the approved Git commit.
6. Record the commit SHA and Vercel deployment URL in the release notes.
7. Keep the previous known-good production deployment available for rollback.

## Secrets and user data

- Never commit `.env`, API keys, service-role keys, access tokens, private keys, database passwords, or production data.
- Commit only a sanitized `.env.example` containing variable names and safe placeholders.
- Keep Gemini and Supabase credentials in Vercel Environment Variables or an approved secret manager.
- If a secret is ever committed, rotate it; deleting the file in a later commit is not sufficient.

## Recovery procedure

- Recover from the latest complete source snapshot, not from compiled deployment output.
- Compare recovered source against the latest production deployment before merging.
- Preserve Supabase configuration, authentication, Gemini integration, nutrition logic, and working UI unless a reviewed change requires otherwise.
- Never overwrite `main` with an incomplete recovery.
- Mark recovered files and unverified behavior clearly; do not claim a complete recovery until every required file is present and the app builds.

## Current recovery status — 2026-12-21

- Vercel project: `spartan`.
- Existing repository: `kingkuyajasper/mydiet`.
- A Vercel production deployment exposes an incomplete source listing with 23 files.
- An earlier production deployment exposes a richer listing with 34 files, including nutrition modules and a nutrition test.
- Some large source-file responses are truncated by the retrieval interface. The complete application source has therefore **not** yet been recovered into this repository.
- Do not merge this recovery branch into main until end-to-end photo analysis and iPhone testing pass. It now contains a restored application UI and Gemini API endpoint, deployed as a preview.
