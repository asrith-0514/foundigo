# FOUNDIGO System Architecture

This document describes the architecture of the **FOUNDIGO** frontend repository and how it separates implemented client/SSR responsibilities from the planned external backend.

---

## 1. High-Level System Boundary

```mermaid
flowchart LR
  User["Campus User Browser"] -->|"HTTPS / SSR & SPA"| Frontend["FOUNDIGO TanStack Start Frontend"]
  Frontend -->|"Theme preference only"| Storage["Browser localStorage (foundigo-theme)"]
  Frontend -.->|"Planned: VITE_FOUNDIGO_API_BASE_URL"| Backend["Separate FOUNDIGO Backend API (Not in this repo)"]
  Backend -.->|"Planned: Server-side only"| DB["Report & Match Store"]
  Backend -.->|"Planned: Server-side only"| ObjStore["Image Storage (e.g. GCS / Firebase Storage)"]
  Backend -.->|"Planned: Server-side only"| AI["AI Analysis (e.g. Gemini API)"]
```

- **Implemented today**: `Frontend` (TanStack Start + React 19 + TanStack Router + TanStack Query) and `Browser localStorage` (`foundigo-theme`).
- **Pending / external**: `Separate FOUNDIGO Backend API` and any database, object storage, or AI service behind it.

---

## 2. Frontend Responsibilities (Implemented)

### Routing & SSR (`src/routes/`, `src/router.tsx`, `src/server.ts`, `src/start.ts`)
- **File-based routing**: Ten routes (`/` , `/explore`, `/report`, `/reports`, `/reports/$id`, `/matches`, `/matches/$id`, `/verification/$id`, `/recovery/$id`, `/privacy`) compiled into `src/routeTree.gen.ts`.
- **Per-request Query isolation**: `getRouter()` creates a fresh `QueryClient` per request to prevent cross-request SSR data leaks.
- **URL search state**: `/explore`, `/report`, and `/reports` validate query params with `zodValidator` (`@tanstack/zod-adapter`).
- **Server middleware**:
  - `errorMiddleware` and `src/server.ts` (`normalizeCatastrophicSsrResponse`, `error-capture.ts`, `error-page.ts`) intercept unhandled 500s / h3 `HTTPError` responses and render a clean HTML fallback.
  - `csrfMiddleware` protects `serverFn` handlers from cross-site requests.

### Presentation & State (`src/components/foundigo/`, `src/styles.css`)
- **Layout (`layout.tsx`)**: Sticky desktop header, mobile bottom navigation bar, dark/light theme toggle, route transitions via `motion/react` (`<MotionConfig reducedMotion="user">`), and skip-to-content link.
- **5-Step Report Form (`report-form.tsx`)**: Holds `ReportDraft` and `File` preview (`URL.createObjectURL`) strictly in React state; validates inputs via `validateStep` and `validateImage`.
- **Fail-Closed Service Boundary (`src/lib/foundigo.ts`)**: `foundigoService` currently returns `"unavailable"` for feeds and rejects submissions so the UI never displays fabricated items, matches, or confirmation banners.

---

## 3. Planned Backend Responsibilities (Not Yet Connected)

The separate FOUNDIGO backend is expected to own:
- Report persistence (`lost` and `found` records) with strict separation between public metadata and private verification fields.
- Anonymous browser-session / identity scoping for `/reports` ("My reports").
- Image validation, sanitization/EXIF stripping, storage, and access-controlled serving.
- Deterministic matching engine producing public evidence strings (`PublicMatch.evidence[]`).
- Ownership verification challenge/answer evaluation and recovery confirmation state transitions.

---

## 4. Core User & Data Flows

### A. Report Intake & Image Upload Flow

```mermaid
flowchart TD
  S0["Step 1: Select Lost or Found"] --> S1["Step 2: Optional Photo (<= 5 MB JPG/PNG/WebP)"]
  S1 -->|"Local URL.createObjectURL"| Preview["In-memory Image Preview"]
  S1 --> S2["Step 3: Public Item Details"]
  S2 --> S3["Step 4: Date (<= today) & Campus Location"]
  S3 --> S4["Step 5: Private Identifying Details"]
  S4 --> Review["Draft Review (privateDetails masked)"]
  Review -->|"Current: fails closed"| Pending["Error: Awaiting backend integration"]
  Review -.->|"Planned: POST /api/reports"| API["Backend Validation, Storage & Persistence"]
```

- **Implemented**: Steps 1–5, client validation (`validateStep`, `validateImage`), local object-URL preview, masked draft review, and honest failure message.
- **Planned**: Sending the multipart/JSON payload to the backend and redirecting to a created report record.

### B. Explore, Matching, Verification & Recovery Lifecycle

```mermaid
sequenceDiagram
  participant U as User
  participant FE as FOUNDIGO Frontend
  participant BE as Separate Backend (Planned)

  U->>FE: Browse /explore with URL filters
  FE->>BE: GET /api/reports (Currently unavailable -> empty state)
  BE-->>FE: PublicItem[] (no privateDetails)
  U->>FE: Review /matches & /matches/$id
  FE->>BE: GET /api/matches (Currently unavailable -> empty state)
  BE-->>FE: PublicMatch[] (lost, found, evidence[])
  U->>FE: Open /verification/$id
  Note over FE: Currently disabled pending endpoint
  FE-.->BE: Submit private ownership answer (Planned)
  U->>FE: Open /recovery/$id
  Note over FE: Currently disabled pending endpoint
  FE-.->BE: Confirm safe handover recovery (Planned)
```

---

## 5. Data Privacy Boundaries

1. **Public Models (`PublicItem`, `PublicMatch`)**: Contain only `id`, `name`, `category`, `type`, `date`, `location`, optional `imageUrl`, `status`, and `evidence[]`. No emails, phone numbers, student IDs, or `privateDetails` exist in public types.
2. **Ephemeral Client Drafts**: `ReportDraft` (including `privateDetails`) is never written to `localStorage`, `sessionStorage`, or cookies. Navigating away discards it.
3. **No Fabricated Scores**: Matches explicitly warn *"A match is a lead, not proof of ownership"* and omit numeric confidence percentages unless a verified backend contract supplies non-misleading evidence.
