# myDiet — Ten-Task Reliability and Security Follow-up

**Branch:** `joseph/reliability-security-audit-10`  
**Base:** `main`  
**Scope:** Follow-up audit of the existing camera-first application, building on the 20-task hardening already present in the repository.

## Execution ledger

| # | Workstream | Result in this cycle | Evidence / remaining boundary |
|---:|---|---|---|
| 1 | End-to-end camera workflow | Audited existing capture-to-analysis path and CI coverage | Camera permission, capture, photo preparation, API request and review/save flow exist. WebKit CI exercises startup and permission denial. Real-device capture and real photo POST remain unverified. |
| 2 | API failure resilience | Existing diagnostics workstream verified | PR #23 adds provider failure categories and safe structured logs; both CI jobs passed. PR remains open and its changes are not yet in production. |
| 3 | Image processing optimization | Existing implementation verified | The prepared JPEG is used for both preview and analysis; API enforces 4 MB and JPEG/PNG/WebP signature checks. Physical-device profiling remains outstanding. |
| 4 | Persistence and recovery | Existing implementation verified | IndexedDB transaction close/error/abort handling and bounded history metadata loading are present. Data remains device-local; cross-device sync is not implemented. |
| 5 | Repository secret audit | Blocked / not certified | GitHub secret-scanning API access returned 403 for this integration. No full-history secret scan was run. Do not treat this as a clean-history certification. |
| 6 | Dependency vulnerability audit | Implemented in CI; result pending | Added explicit `npm audit --audit-level=high` after locked dependency installation. The next GitHub Actions run must report the actual advisory status. |
| 7 | API input and abuse protection | Existing baseline verified; production gap remains | Content-length and file-size checks, signature validation, and a bounded per-instance limiter exist. This is not a durable distributed quota or authentication system. |
| 8 | Mobile Safari compatibility | Automated proxy passed on existing PRs | PR #23 and #24 WebKit jobs passed. This is not a physical iPhone Safari certification. |
| 9 | Observability | Existing diagnostics verified; dashboard not present | PR #23 adds request-correlated provider status/category logging without raw provider messages. Vercel showed no runtime error clusters in the latest 30-minute window; no dedicated dashboard was added. |
| 10 | Regression suite | Strengthened in this branch | Client response validation now mirrors the server schema more closely; added cases for category, serving, cooking method, assumption arrays, nutrient limits and bounding-box minimums. Core CI and WebKit compatibility jobs passed for this branch. |

## Changes made in this cycle

- Added a high-severity dependency audit gate to the canonical GitHub Actions workflow.
- Tightened the client-side analysis response validator to enforce the server's food metadata, nutrition bounds, assumption arrays and normalized annotation bounds.
- Expanded analysis-contract tests to cover malformed and out-of-range responses.
- Preserved the existing camera, API, nutrition and IndexedDB architecture; no backend migration or credential changes were made.

## Security and release boundaries

- A successful dependency audit has not yet been observed; the CI job is the verification mechanism.
- Repository-wide and historical secret scanning remain unverified because the connected GitHub integration could not read the alert endpoint. No secret values were accessed or copied.
- The current in-memory rate limiter is only per process. Before unrestricted public launch, add authenticated identity and a durable shared quota/cost-control layer.
- A real photo-analysis POST and physical iPhone Safari test are still required before production acceptance.
- Do not merge or deploy until the new CI audit and regression checks pass.


## Follow-up hardening cycle

- Added a generation-based camera permission gate so late `getUserMedia()` resolutions cannot resurrect a camera stream after navigation, unmount, or backgrounding.
- Added explicit media-track cleanup and unit tests for stale requests and cleanup failures.
- Hardened USDA reference ingestion: nutrient values must be actual finite numbers and accepted FDC identifiers must be positive safe integers.
- Added regression coverage for invalid reference records, partial upstream failures, and the eight-lookup cap.
- Nutrition scaling now rejects zero, negative, non-finite weights and malformed nutrient inputs instead of silently treating a zero original weight as one gram.
- The WebKit CI job now runs the deployed-style HTTP smoke suite against its local production server, including homepage, status endpoint and analysis method checks.
