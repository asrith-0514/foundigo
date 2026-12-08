# FOUNDIGO Testing Guide

## Testing Stack

- **Runner**: Vitest (`vitest.config.ts`)
- **DOM Environment**: `jsdom`
- **Component & DOM Assertions**: `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom`
- **Setup & Polyfills**: [src/test/setup.ts](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/test/setup.ts) provides jsdom stubs for `window.scrollTo`, `window.matchMedia`, `IntersectionObserver`, `URL.createObjectURL`, `URL.revokeObjectURL`, and `PointerEvent` (required by `motion-dom` keyboard press handlers).
- **Route Test Harness**: [src/test/test-utils.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/test/test-utils.tsx) renders the full TanStack Router `routeTree` with `createMemoryHistory` and a fresh `QueryClient`.

---

## Running Tests

```sh
npm test          # Single-pass test run (vitest run)
npm run test:watch # Watch mode during development
```

---

## Current Test Suite Organization (`src/test/`)

| File | Scope | What Is Verified |
| --- | --- | --- |
| [foundigo.test.ts](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/test/foundigo.test.ts) | Unit | `validateStep` required fields & future date rejection, `validateImage` MIME/size rules, fail-closed `getFeed()` and `submitReport()`. |
| [app-routing.test.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/test/app-routing.test.tsx) | Route matching | Verifies `/` resolves to an application route instead of root fallback. |
| [report-form.test.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/test/report-form.test.tsx) | Component | Lost/found selection, `initialType`, multi-step error alerts, invalid/oversized image rejection, WebP preview & removal, future date rejection, masked `privateDetails` in draft review, and fail-closed submit check. |
| [explore.test.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/test/explore.test.tsx) | Route + UI filtering | Disconnected backend banner/empty state, URL-backed search/type/category/location/date filtering & clear-all (using `QueryClient` UI fixtures), and `ExploreError` boundary when `queryFn` rejects. |
| [reports.test.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/test/reports.test.tsx) | Route + Component | `/reports` `All`/`Lost`/`Found` tab state, empty state (`YOUR REPORTS / 00`), pending session notice, `/reports/$id` unavailable state, and disabled recovery confirmation on `/recovery/$id`. |
| [matches.test.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/test/matches.test.tsx) | Route + Component | `/matches` empty state & golden rule banner, `/matches/$id` unavailable view without invented scores, `MatchCard` evidence display without percentages/confidence claims, and disabled `/verification/$id` controls. |
| [navigation-a11y.test.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/test/navigation-a11y.test.tsx) | Navigation & Accessibility | All 6 main routes + 404 route, desktop & mobile nav links, skip link & `<main id="main-content">`, local `/campus-collage-fallback.svg` hero asset, `localStorage` dark/light theme toggle, and keyboard focusability. |

---

## Known Testing Gaps

The following test categories **do not exist yet** and must be added once the separate backend is connected:
- **Real API contract tests**: Schema validation against live/recorded payloads from `/api/reports`, `/api/matches`, and image endpoints.
- **Backend integration tests**: Multipart form submission, anonymous session cookies, CORS preflight/credentials behavior, and server-side validation responses.
- **Matching engine tests**: Deterministic candidate pairing and evidence generation (lives in the separate backend).
- **Ownership verification & recovery workflow tests**: Interactive verification prompts, answer submission, authorization checks, and recovery status transitions.
- **Browser End-to-End (E2E) tests**: Playwright/Cypress tests running against a live server (`vite dev` or `vite preview`) verifying real CSS layout, real image loading, and full multi-page flows.
