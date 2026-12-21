# UI-to-Engineering Integration Contract

## Purpose

Integrate design work into the existing camera-first application without replacing working capture, analysis, nutrition, or persistence behavior.

## Stable boundaries

- Keep src/app/CameraCapture.tsx as the camera lifecycle boundary unless a reviewed change proves a replacement is necessary.
- Keep src/app/api/analyze/route.ts as the server analysis boundary.
- Keep nutrition calculations and validation in the existing src/lib domain modules.
- Keep IndexedDB access behind the existing persistence module.
- UI components consume typed data and callbacks; they do not call OpenAI directly or duplicate nutrition calculations.

## Handoff package

Every design handoff includes:
- Component/screen inventory and intended route.
- Responsive behavior, including iPhone safe areas and viewport behavior.
- Design tokens, typography, spacing, colors and motion specifications.
- Asset manifest with file names, formats, dimensions and licensing/source notes.
- Loading, empty, success, error, retry, permission-denied and offline states.
- Accessibility labels and keyboard/focus behavior.
- Exact data fields consumed and callbacks emitted.
- Acceptance screenshots or reproducible visual reference.

## Integration sequence

1. Review the handoff and map each visual element to an existing component.
2. Identify new components separately from existing functionality.
3. Agree on typed props and state ownership before implementation.
4. Integrate one screen or component group at a time.
5. Test camera permissions, capture, analysis submission, editing and persistence after each meaningful integration.
6. Compare at 390x844 and 393x852 viewports, plus narrow and landscape viewports.
7. Merge only after CI passes and review confirms no duplicate business logic or broken camera lifecycle.

## Non-negotiable behavior

- Opening the app must not trigger an unhandled IndexedDB initialization failure.
- Camera permission is requested only after a user action.
- Permission denial must leave the app mounted and recoverable.
- The same prepared image is used for preview and analysis.
- Analysis progress and results must reflect actual server state.
- Unknown portion weights and nutrition remain clearly labeled as estimates.
- A provider failure must not be presented as a successful scan.
- Design integration must not introduce fake data into production paths.

## Visual acceptance

Review iPhone safe areas, clipped content, horizontal overflow, unreadable text, scroll trapping, oversized controls and loading transitions. Automated WebKit checks are a compatibility proxy, not a substitute for physical iPhone Safari acceptance.
