# FOUNDIGO

**FOUNDIGO** is a campus Lost & Found web application designed to reunite students with lost belongings through structured public clues, deterministic matching leads, and privacy-preserving ownership verification.

> **Current Repository Scope & Status:** This repository contains the standalone **TanStack Start frontend**. Integration with the separate FOUNDIGO backend (report persistence, image storage/retrieval, anonymous session scoping, matching engine, ownership verification, recovery confirmation) and Google Cloud / Gemini services is **pending**. The frontend fails closed and never fabricates reports, matches, confidence scores, or verification results.

---

## Problem Statement

Campus lost-and-found workflows are typically fragmented across bulletin boards, chat groups, and manual desk logs:
- Reporters struggle to search or filter unstructured posts by item category, campus zone, and date.
- Sharing identifying proof (serial numbers, student IDs, unique contents) in public posts creates theft and privacy risks.
- Finders and owners lack a guided flow that separates **public discovery** from **private ownership verification**.

## Proposed Solution

FOUNDIGO separates the recovery journey into distinct, privacy-conscious stages:
1. **Structured 5-step intake** (`/report`): Collects report type (`lost` / `found`), optional photo preview, public item details, campus time/location, and **private identifying details** kept out of public views.
2. **Searchable campus feed** (`/explore`): Filters public items by keyword, report type, category, campus location, and date via typed URL search parameters.
3. **Evidence-first match leads** (`/matches`, `/matches/$id`): Displays side-by-side comparisons and public matching evidence (`"A match is a lead, not proof of ownership"`) without fabricated confidence percentages.
4. **Private verification & safe recovery** (`/verification/$id`, `/recovery/$id`, `/privacy`): Dedicated workflows gated behind backend confirmation and safe daytime campus handover guidance.

---

## Main Features (Frontend Implemented)

- **Landing Experience (`/`)**: Hero presentation with local SVG fallback artwork (`public/campus-collage-fallback.svg`), category bento grid, live feed summary panels, 3-step explainer, and privacy strip.
- **Explore Feed (`/explore`)**: URL-persisted search (`q`, `type`, `category`, `location`, `date`) using `@tanstack/zod-adapter`, loading skeleton, error boundary, and fail-closed offline state.
- **5-Step Report Form (`/report`)**: Client-side step validation (`validateStep`), image type/size validation (`validateImage`: JPG/PNG/WebP up to 5 MB) with in-memory `URL.createObjectURL` preview, and a draft review that masks `privateDetails`.
- **My Reports & Details (`/reports`, `/reports/$id`)**: Report type filter tabs (`All`, `Lost`, `Found`), pending session-access notices, and detail shell.
- **Matches & Details (`/matches`, `/matches/$id`)**: Match cards and comparison layout with explicit non-ownership disclaimers.
- **Verification, Recovery & Privacy (`/verification/$id`, `/recovery/$id`, `/privacy`)**: Disabled pending controls awaiting backend endpoints plus campus handover safety guidance.
- **Theme & Accessibility**: Dark-first `oklch` design system with light mode toggle (`localStorage` key `foundigo-theme`), skip link, semantic landmarks, responsive mobile bottom navigation, and `prefers-reduced-motion` support.

---

## Technology Stack

- **Framework & SSR**: TanStack Start (`@tanstack/react-start`), Nitro (`cloudflare-module` preset)
- **Routing & State**: TanStack Router (`@tanstack/react-router`), TanStack Query (`@tanstack/react-query`), `@tanstack/zod-adapter`, `zod`
- **UI & Styling**: React 19, TypeScript 5.8 (`strict`), Tailwind CSS v4 (`@tailwindcss/vite`), semantic `oklch` CSS tokens (`src/styles.css`), `lucide-react`, `motion`
- **Tooling & Testing**: Vite 8, Vitest 4, React Testing Library, `jsdom`, ESLint 9, Prettier 3

---

## Architecture Overview

- **Route Modules (`src/routes/`)**: Own document `<head>` metadata (`pageHead`), URL search parameter validation, and initial SSR/client query preloading (`queryClient.ensureQueryData(feedOptions)`).
- **Presentation Layer (`src/components/foundigo/`)**: Implements layout shell, homepage, 5-step report form, item/match cards, and pending status pages.
- **Service & Validation Boundary (`src/lib/foundigo.ts`)**: Single integration point reading `VITE_FOUNDIGO_API_BASE_URL` and defining public-only presentation models (`PublicItem`, `PublicMatch`), `ReportDraft`, `validateStep`, and `validateImage`.
- **SSR & Error Handling (`src/server.ts`, `src/start.ts`)**: Wraps SSR requests with CSRF middleware for server functions and catastrophic 500 error capture/fallback rendering.

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for detailed diagrams and lifecycle flows.

---

## Project Structure

```text
foundigo-campus-compass/
├── docs/                           # Technical, API, testing, security & evaluation docs
├── public/                         # Static assets (SVG hero fallback, favicon, robots.txt)
├── src/
│   ├── components/
│   │   ├── foundigo/               # Core FOUNDIGO pages, layout, form & cards
│   │   └── ui/                     # Reusable shadcn/ui primitives (Radix-based)
│   ├── hooks/                      # Shared React hooks (use-mobile)
│   ├── lib/                        # Service boundary, category icons, SSR error utils
│   ├── routes/                     # TanStack Start file-based routes
│   ├── test/                       # Vitest unit, component, route & a11y test suites
│   ├── router.tsx                  # Per-request QueryClient & Router factory
│   ├── routeTree.gen.ts            # Auto-generated TanStack route tree
│   ├── server.ts                   # SSR entry & h3 500 error normalizer
│   ├── start.ts                    # TanStack Start middleware (error + CSRF)
│   └── styles.css                  # Tailwind v4 + oklch theme tokens & responsive styles
├── .env.example                    # Public backend origin variable template
├── .npmrc                          # npm legacy-peer-deps setting for zod v4 compatibility
├── AGENTS.md                       # Repository architecture guardrails
├── INTEGRATION.md                  # Backend integration checklist
├── eslint.config.js                # ESLint + Prettier + React Hooks config
├── package.json                    # Dependencies and scripts
├── tsconfig.json                   # Strict TypeScript compiler configuration
├── vite.config.ts                  # Vite + TanStack Start + Nitro build configuration
└── vitest.config.ts                # Vitest + jsdom configuration
```

---

## Prerequisites

- **Node.js**: `>= 22` (verified on `v24.16.0`)
- **npm**: `>= 10` (verified on `11.13.0`)

## Installation

```sh
npm install
```

*(Note: `.npmrc` sets `legacy-peer-deps=true` because `@tanstack/zod-adapter@1.167.0` specifies `zod@^3.23.8` as a peer dependency while TanStack Start uses `zod@^4.6.7`.)*

## Environment Setup

Copy `.env.example` to `.env` when connecting the separate backend:

```sh
cp .env.example .env
```

Available variable:
- `VITE_FOUNDIGO_API_BASE_URL` — Public origin of the FOUNDIGO backend API (leave empty while disconnected; never place secrets in `VITE_*` variables).

## Local Development

```sh
npm run dev
```

Starts the Vite development server on port `8080`.

## Testing & Quality Checks

```sh
npx tsc --noEmit   # TypeScript strict check
npm run lint       # ESLint + Prettier formatting check
npm test           # Vitest unit, component, route & accessibility suite
```

## Production Build & Preview

```sh
npm run build      # Builds client, SSR, and Nitro server bundles into .output/
npm run preview    # Previews the built application locally
```

## Deployment Information

`vite.config.ts` configures Nitro with `defaultPreset: "cloudflare-module"`, emitting:
- `.output/public/` — Static client assets and `_headers`
- `.output/server/` — Cloudflare Worker server bundle and generated `wrangler.json`

Deploy prebuilt Nitro output with `npx nitro deploy --prebuilt` (requires Wrangler / Cloudflare credentials outside this repository).

---

## Current Implementation Limitations

- **No live backend connection**: `foundigoService.getFeed()` returns `{ status: "unavailable", items: [], matches: [] }`, and `foundigoService.submitReport()` throws an unavailability error without persisting data.
- **No persistent report drafts**: Drafts and image previews exist strictly in React component state and are discarded on navigation or reload.
- **No ownership verification or recovery confirmation**: `/verification/$id` and `/recovery/$id` render disabled pending controls until backend endpoints exist.
- **No Google service SDKs integrated**: Gemini / Cloud Storage / Firestore integrations are documented architectural options only (see [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) and [docs/EVALUATION.md](./docs/EVALUATION.md)).
- **Hero illustration fallback**: The original raster `foundigo-campus-collage.png` was absent from the export, so [public/campus-collage-fallback.svg](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/public/campus-collage-fallback.svg) is served locally to preserve the hero layout.
