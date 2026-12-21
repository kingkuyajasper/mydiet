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

Requirements: Node.js 24 (matching the Vercel project runtime) and npm.

```bash
cd src
npm install
cp .env.example .env.local
npm run dev
```

Set `OPENAI_API_KEY` in `.env.local` for local analysis. Optional model configuration uses `OPENAI_MODEL`; optional USDA enrichment uses `USDA_API_KEY`. Never commit `.env.local` or secret values.

## Verification

```bash
cd src
npm test
npx tsc --noEmit
npm run build
```

The repository currently does not contain a committed npm lockfile. Until one is generated and reviewed, `npm install` is not a fully reproducible dependency install.

## Source control

- Canonical branch: `main`
- Work through feature branches and pull requests.
- Vercel previews are not production acceptance.
- Do not promote to production until automated checks, real photo-analysis verification and physical iPhone acceptance pass.

See [Source Control Rules](SOURCE_CONTROL.md), [Recovery Status](RECOVERY_STATUS.md), and [Execution Plan](docs/EXECUTION_PLAN.md).
