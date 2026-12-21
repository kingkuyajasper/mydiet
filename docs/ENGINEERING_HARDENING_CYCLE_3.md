# myDiet — Engineering Hardening Cycle 3

**Pull request:** #26  
**Branch:** `joseph/camera-data-integrity-hardening`  
**Base:** `main`  
**Dependency:** PR #25 is included in this branch as a prerequisite; review it first.

## Ten executed tasks

| # | Task | Code change | Verification |
|---:|---|---|---|
| 1 | Prevent stale camera permission results | Added a generation-based request gate | Unit tests cover superseded requests |
| 2 | Cancel pending camera access on backgrounding | Invalidate the request generation on visibility changes | Unit test covers invalidation |
| 3 | Prevent camera streams surviving component unmount | Invalidate pending requests during unmount cleanup | Code path reviewed; browser job covers launch and permission recovery |
| 4 | Release every camera track safely | Centralized stream cleanup; one failed track stop does not prevent remaining tracks from stopping | Unit tests cover multiple tracks and thrown stop handlers |
| 5 | Reject coerced USDA nutrient values | Require actual finite numeric nutrient values instead of coercing null/string values to zero | Regression test covers null nutrient data |
| 6 | Validate USDA reference identity | Require a positive safe-integer FoodData Central ID and a non-empty description | Regression test covers missing IDs |
| 7 | Preserve fallback behavior during partial USDA outages | Keep successful reference matches while failed lookups retain AI estimates | Partial-failure test |
| 8 | Verify USDA lookup cost bound | Test that no more than eight external lookups are issued and overflow items remain in the result | Lookup-cap test |
| 9 | Prevent invalid portion scaling | Reject non-positive/non-finite weights and malformed nutrient values | Nutrition regression tests |
| 10 | Expand release smoke coverage | Run HTTP smoke tests against the CI production server after WebKit startup | CI tests homepage, status endpoint and POST-only analysis route |

## Engineering boundaries

- USDA failures still fall back to AI estimates; reference matching is not a guarantee of exact food identity.
- The camera tests exercise lifecycle gates and stream cleanup. They do not replace a physical iPhone camera-permission and capture test.
- The WebKit workflow is a compatibility proxy, not a physical iOS Safari certification.
- No production secrets, environment variables, Supabase settings, schema migrations, or production data were changed.
- PR #26 is draft and not merged. No production deployment was performed.
