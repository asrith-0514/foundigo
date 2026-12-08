# FOUNDIGO API Integration Reference

## Current Status

The frontend in this repository is **not yet connected** to the separate FOUNDIGO backend.

All integration logic lives in [src/lib/foundigo.ts](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/lib/foundigo.ts). Until the backend's exact request/response schemas, CORS/cookie policy, and error formats are verified against the backend source:
- `getApiBaseUrl()` reads `import.meta.env["VITE_FOUNDIGO_API_BASE_URL"]` (currently unset in `.env.example`).
- `foundigoService.getFeed()` returns `{ status: "unavailable", items: [], matches: [], message }`.
- `foundigoService.submitReport()` throws `Error("Report submission is awaiting integration. Your report has not been saved.")`.

No undocumented endpoints or fabricated payloads are called by the frontend.

---

## Frontend Presentation Contracts (`src/lib/foundigo.ts`)

Any future API adapter in `src/lib/foundigo.ts` must map verified backend responses into these public-only TypeScript interfaces:

```ts
export type ReportType = "lost" | "found";

export interface PublicItem {
  id: string;
  name: string;
  category: string;
  type: ReportType;
  date: string;
  location: string;
  imageUrl?: string;
  status: string;
}

export interface PublicMatch {
  id: string;
  lost: PublicItem;
  found: PublicItem;
  evidence: string[];
}
```

And client-side draft input collected by `ReportForm`:

```ts
export interface ReportDraft {
  type: ReportType | "";
  name: string;
  category: string;
  description: string;
  colour: string;
  characteristics: string;
  date: string;
  time: string;
  location: string;
  privateDetails: string;
}
```

---

## Backend Endpoints Expected for Integration (Per `INTEGRATION.md`)

The table below lists the integration targets documented in [INTEGRATION.md](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/INTEGRATION.md). **Request/response schemas and auth rules are intentionally marked as pending verification** against the separate backend codebase.

| Method | Path | Frontend Consumer | Purpose | Auth / Session Requirement | Status |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/reports` | `/report` (`ReportForm`) | Create lost/found report + optional image upload | TBD (verify session cookie/token issuance) | Pending schema & upload format confirmation |
| `GET` | `/api/reports` | `/`, `/explore`, `/reports` | Retrieve public report feed (and session-scoped reports if separated) | Public feed vs session-scoped access TBD | Pending schema, pagination & filter contract |
| `GET` | `/api/reports/[id]` | `/reports/$id` | Retrieve public report details | TBD (must not leak `privateDetails`) | Pending schema & 404/403 behavior |
| `GET` | `/api/reports/[id]/image` | `ItemCard` (`imageUrl`) | Serve uploaded item photo | TBD (CORS, MIME, privacy gating) | Pending MIME & access control verification |
| `GET` | `/api/matches` | `/matches`, `/matches/$id` | Retrieve candidate match leads & public evidence | Session-scoped per reporter | Pending schema & evidence array contract |
| TBD | Ownership verification | `/verification/$id` | Fetch verification prompt & submit private proof | Session / owner-scoped | **No endpoint supplied yet** |
| TBD | Recovery confirmation | `/recovery/$id` | Confirm safe item handover / mark recovered | Party / service confirmation | **No endpoint supplied yet** |

---

## Client Validation Rules Currently Enforced

Implemented in [src/lib/foundigo.ts](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/lib/foundigo.ts):
- **Step 0**: `draft.type` must be `"lost"` or `"found"`.
- **Step 2**: `draft.name.trim()`, `draft.category`, and `draft.description.trim()` are required.
- **Step 3**: `draft.date` and `draft.location` are required; `draft.date` must not exceed today's `YYYY-MM-DD` date.
- **Image (`validateImage`)**: MIME type must be `image/jpeg`, `image/png`, or `image/webp`; size must be `<= 5 * 1024 * 1024` bytes (5 MB).

Backend endpoints must re-validate all fields, image signatures, and size limits server-side.
