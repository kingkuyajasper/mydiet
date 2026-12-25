# SPARTAN / MyDiet

Camera-first meal logging for iPhone and the web.

## Native iPhone app

Open `ios/MyDietNative.xcodeproj` in Xcode 27 with the **myDiet** scheme. The SwiftUI app uses on-device Apple Intelligence for photo suggestions, an offline USDA catalog and a local meal log. Manual entry works without a model. See the [iPhone setup and testing guide](ios/README.md).

## Web app stack

- Next.js, React and TypeScript
- Server-side OpenAI vision analysis through `/api/analyze`
- Deterministic nutrition totals and macro-consistency checks
- Optional USDA FoodData Central enrichment
- Browser IndexedDB for local meal history

Supabase cloud persistence, account authentication, Gemini provider integration and cross-device sync are not currently implemented. See [Architecture](docs/ARCHITECTURE.md) for the verified baseline and explicit gaps.

## Web development

Requirements: Node.js 24 and npm.

```bash
cd src
npm ci
cp .env.example .env.local
npm run dev
```

Set `OPENAI_API_KEY` in `.env.local` for local analysis. Optional model configuration uses `OPENAI_MODEL`; optional USDA enrichment uses `USDA_API_KEY`. Never commit `.env.local` or secret values.

## Web verification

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
