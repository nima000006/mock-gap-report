# Mock Gap Report

A private MVP that summarizes Mock Service Worker’s observed API traffic by test scenario and renders a PR-ready Markdown table. The interactive demo runs real MSW handlers against a synthetic dashboard: overview, student directory, and service request submission. It is not connected to the existing Admin Panel repository or any production backend.

## Run locally

Requires Node.js 22.18+ (Node in the 22 line) or 24, and npm.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Start with **Omit the student filters mock** checked and select **Run scenarios**. The report should show **3 mocked · 1 missing**, specifically `GET /api/student-filters` in the Student directory scenario. Uncheck and rerun: **4 mocked · 0 missing**.

## Use the recorder

The TypeScript module `src/recorder.ts` exports `createRecorder`, `toMarkdown`, and `hasGaps`. In your MSW setup, connect the recorder to:

- `request:start` → `observe(event)`
- `request:unhandled` → `mark(event.requestId, "gap")`
- `response:mocked` / `response:bypass` → `mark(event.requestId, "mocked")` / `mark(event.requestId, "bypassed")`

Call `begin("a fixed scenario label")` before the scenario and `await finish()` after the API work has completed. The demo keeps scenarios sequential. Provide an application-owned origin, path prefix, and route templates; do not use real URL values as templates or scenario titles. Requests outside the configured boundary are ignored. Unknown paths within it are reported as `[unmapped route]`. The output contains only a method, a fixed route template or fallback, and an outcome. No URL query, header, response/request body, or runtime URL path value is kept in the report.

An explicit bypass is distinct from a missing handler. A captured request without a terminal event is reported as unobserved, not as success. Requests that never enter MSW are outside the recorder’s view; an empty report is not a pass. In the demo, the deliberate miss only reaches a synthetic same-origin URL. In a real project, configure MSW to block unexpected requests if you do not want them to reach the original endpoint.

## Checks

```sh
npm test                        # unit tests
npm run build                   # TypeScript + static production bundle
npx playwright install chromium --only-shell
npm run test:e2e                # browser regression + normal gate
npm run test:evidence           # deliberately removes the filters mock; must exit nonzero
```

Optionally set `CHROMIUM_PATH` to an already installed Chromium executable for Playwright. The preview runs on localhost or HTTPS with service workers enabled; unzip/file:// is not supported. The production preview is in `dist/`. Its assets and service worker are scoped to its URL directory, so it can also be hosted under a subpath with a trailing slash.
