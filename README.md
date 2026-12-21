# MyDiet

Camera-first meal logging with AI-assisted food identification and traceable nutrition data.

MyDiet analyzes a meal photo to suggest visible foods and portion cues, resolves selected foods against nutrition reference data, and lets the user review and correct the result before saving.

## Integrity first

- Photos do not provide exact food weights.
- Model estimates, user-entered quantities, and reference-derived nutrition are clearly distinguished.
- Uncertainty and unmatched foods are surfaced rather than hidden.
- Nutrition calculations retain source and serving basis.

## Architecture and delivery

- [Architecture](docs/ARCHITECTURE.md)
- [Execution plan](docs/EXECUTION_PLAN.md)

## Planned stack

Expo / React Native / TypeScript, Supabase, Gemini Vision (server-side), USDA FoodData Central, and GitHub Actions.

Implementation is staged. See the execution plan for phase exit criteria.
