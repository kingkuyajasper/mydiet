# Production Release Checklist

## Before merge

- [ ] PR is based on the latest main.
- [ ] Scope and changed files are understood.
- [ ] No secrets, user data, or generated build output are committed.
- [ ] Tests cover the changed behavior.
- [ ] npm ci succeeds from src/.
- [ ] npm test passes.
- [ ] npx tsc --noEmit passes.
- [ ] npm run build passes.
- [ ] iPhone-sized WebKit compatibility job passes when relevant.
- [ ] Reviewer checks camera, API, nutrition, storage and security boundaries.

## Before production acceptance

- [ ] Vercel deployment is READY and targets production.
- [ ] Deployment source SHA exactly matches the intended main commit.
- [ ] Root page returns HTTP 200.
- [ ] /api/status reports expected server-side configuration without exposing secrets.
- [ ] A real image is submitted to /api/analyze and returns schema-valid nutrition output.
- [ ] Provider failures return actionable categories and request IDs.
- [ ] Camera permission denial and retry recovery work on a physical iPhone.
- [ ] Saved meal reload/edit/delete behavior is verified.
- [ ] No unhandled browser errors or failed critical assets are present.

## Release evidence

Record the main commit SHA, Vercel deployment ID and URL, CI run URL and test totals, real scan result category (never attach the user's image or a secret), physical device/browser and acceptance outcome, known limitations, and rollback target.

## Rollback

If a critical check fails, stop promotion. Revert through a reviewed PR or redeploy the last known-good production deployment. Confirm rollback source SHA, HTTP status, status endpoint and camera startup before declaring recovery.
