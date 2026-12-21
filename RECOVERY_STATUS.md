# MyDiet Recovery Status — 2026-12-21

## Branch
`source-recovery`

## Recovered and committed
16 files were copied from the Vercel deployment `dpl_BLd7nUiwZMNcDB8RamSjULAyjgH4` after verifying that the file-content response was not truncated:

- `src/.env.example`
- `src/app/api/status/route.ts`
- `src/app/layout.tsx`
- `src/app/overrides.css`
- `src/lib/composition.ts`
- `src/lib/db.ts`
- `src/lib/nutrition-core.d.mts`
- `src/lib/nutrition-core.mjs`
- `src/lib/nutrition.ts`
- `src/lib/schema.ts`
- `src/lib/types.ts`
- `src/next-env.d.ts`
- `src/next.config.ts`
- `src/package.json`
- `src/tests/nutrition.test.mjs`
- `src/tsconfig.json`

## Not yet recovered
The Vercel source-file retrieval response truncated these files. They are intentionally not committed as source:

- `src/README.md`
- `src/app/api/analyze/route.ts`
- `src/app/globals.css`
- `src/app/page.tsx`

## Safety
- This branch is a recovery staging area only. Do not deploy it or merge it into `main` until the four missing files are recovered, the complete tree is checked, and build/tests pass.
- The `.env.example` contains variable names only and no credentials.
- No production environment-variable values were copied.
- The existing GitHub repository is currently public; repository visibility should be reviewed before proprietary code or secrets are added.
- Do not put API keys, Supabase service-role keys, production data, or real environment files in Git.

## Next actions
1. Retrieve complete versions of the four missing files from the deployment source or a trusted original workspace.
2. Verify the recovered files against the deployed application and inspect the diff.
3. Install dependencies and run `npm test` and `npm run build`.
4. Commit the verified complete recovery and tag the recovery commit.
5. Connect Vercel deployments to the canonical Git repository and deploy only from reviewed commits.
