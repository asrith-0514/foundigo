# FOUNDIGO

FOUNDIGO is an AI-powered campus Lost & Found frontend built with TanStack Start, React, TypeScript, and Tailwind CSS.

> **Integration status:** This repository contains the standalone frontend application. Backend API integration (`VITE_FOUNDIGO_API_BASE_URL`) is currently pending; the UI fails closed without inventing reports, matches, or verification results. See [INTEGRATION.md](./INTEGRATION.md) for the integration checklist.

## Tech Stack

- **Framework:** TanStack Start (`@tanstack/react-start`) + Nitro (`cloudflare-module` preset)
- **Routing & Data:** TanStack Router (`@tanstack/react-router`), TanStack Query (`@tanstack/react-query`), `@tanstack/zod-adapter`
- **UI & Styling:** React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), semantic `oklch` design tokens (`src/styles.css`), `lucide-react`, `motion`
- **Validation & Tooling:** Vite 8, Vitest + Testing Library (`jsdom`), ESLint 9, Prettier

## Getting Started

1. Install dependencies:

   ```sh
   npm install --legacy-peer-deps
   ```

   *(Note: `--legacy-peer-deps` is currently needed because `@tanstack/zod-adapter@1.167.0` specifies `zod@^3.23.8` as a peer dependency while the project uses `zod@^4.6.7`.)*

2. Configure environment variables by copying `.env.example` to `.env` when ready to connect the backend:

   ```sh
   VITE_FOUNDIGO_API_BASE_URL=
   ```

3. Start the development server:

   ```sh
   npm run dev
   ```

## Scripts

- `npm run dev` — Start the Vite development server
- `npm run build` — Build client, SSR, and Nitro server bundles into `.output/`
- `npm run preview` — Preview the production build
- `npm run lint` — Run ESLint across the repository
- `npm run format` — Format files with Prettier
- `npm test` — Run Vitest unit tests
- `npx tsc --noEmit` — Run TypeScript type checking
