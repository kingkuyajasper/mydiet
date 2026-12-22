# SPARTAN / MyDiet

Camera-first AI-assisted meal logging. The current application is a Next.js App Router project in `src/`.

## Current stack

- Next.js, React and TypeScript
- Server-side OpenAI vision analysis through `/api/analyze`
- Deterministic nutrition totals and macro-consistency checks
- Optional USDA FoodData Central enrichment
- Browser IndexedDB for local meal history

Supabase cloud persistence, account authentication, Gemini provider integration and cross-device sync are not currently implemented. See [Architecture](docs/ARCHITECTURE.md) for the verified baseline and explicit gaps.

## Local development

Requirements: Node.js 24 and npm.

```bash
cd src
npm ci
cp .env.example .env.local
npm run dev
```

Set `OPENAI_API_KEY` in `.env.local` for local analysis. Optional model configuration uses `OPENAI_MODEL`; optional USDA enrichment uses `USDA_API_KEY`. Never commit `.env.local` or secret values.

## Verification

```bash
cd src
npm ci
npm test
npx tsc --noEmit
npm run build
```

`src/package-lock.json` is committed. Use `npm ci` to install the exact reviewed dependency tree; do not regenerate the lockfile during normal builds.

## Source control

- Canonical branch: `main`
- Work through feature branches and pull requests.
- GitHub Actions runs tests, TypeScript and the production build using the committed lockfile.
- Vercel previews are not production acceptance.
- Do not promote to production until automated checks, real photo-analysis verification and physical iPhone acceptance pass.

See [Source Control Rules](SOURCE_CONTROL.md), [Recovery Status](RECOVERY_STATUS.md), and [Execution Plan](docs/EXECUTION_PLAN.md).

## Engineering governance

- [Engineering Runbook](docs/ENGINEERING_RUNBOOK.md)
- [UI Integration Contract](docs/DESIGN_INTEGRATION_CONTRACT.md)
- [Production Release Checklist](docs/RELEASE_CHECKLIST.md)
- [Security Policy](SECURITY.md)
