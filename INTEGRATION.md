# FOUNDIGO integration checklist
This is an independent TanStack Start frontend. The original Next.js backend remains unchanged and runs on the owner's machine on port 3000. No local connection is attempted.

## Before enabling requests
- Provide original source and a reachable API origin.
- Set `VITE_FOUNDIGO_API_BASE_URL` (public origin, never secrets).
- Inspect request/response schemas, validation, image upload format, error codes, session cookie behaviour and cross-origin credential/CORS policy.
- Map verified public responses to the presentation models in `src/lib/foundigo.ts` without serializing private identifiers.

## Existing endpoints awaiting integration
- Report creation: `POST /api/reports` — wire form fields only after required fields and upload format are confirmed; show success only on confirmed creation.
- Public report retrieval: `GET /api/reports` — implement server/client-safe initial loading, filters, loading and failure states.
- My reports: verify how anonymous browser-session identity scopes access; never treat the public report feed as personal reports.
- Detail retrieval: `GET /api/reports/[id]` — verify access and missing-record response.
- Image retrieval: `GET /api/reports/[id]/image` — verify access, MIME and privacy restrictions.
- Matching: `GET /api/matches` — inspect actual evidence format and session scoping; do not invent confidence scores.
- Ownership verification: no endpoint supplied; dedicated pending screen does not collect or submit answers.
- Recovery updates: no endpoint supplied; dedicated pending screen cannot confirm recovery.

## Current frontend behaviour
Report drafts and image previews live only in React memory, not browser storage. Navigating away discards the draft. Theme preference is optional browser storage. Reports, matches and statistics are never fabricated. Campus connection notices explain why real records are absent. Submission availability checks fail honestly without saving. Success, true loading/error response handling, ownership verification, and recovery confirmation require the actual backend.

## Dependencies
Added `@tanstack/zod-adapter` for typed optional URL filters. Uses existing React, TanStack Router/Query, Motion (`motion/react`), and Lucide (`lucide-react`), paired with CSS animations and `oklch` design tokens. Google Fonts supplies Plus Jakarta Sans and Space Grotesk. The original raster hero illustration (`foundigo-campus-collage.png`, previously hosted via `/__l5e/assets-v1/...`) was not included in the exported files, so the hero renders a local SVG fallback at `public/campus-collage-fallback.svg` preserving the layout and alt description.
