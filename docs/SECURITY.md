# FOUNDIGO Security & Privacy Posture

## 1. Public vs. Private Data Separation

- **Public presentation models** (`PublicItem`, `PublicMatch` in [src/lib/foundigo.ts](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/lib/foundigo.ts)) expose only non-identifying attributes (`id`, `name`, `category`, `type`, `date`, `location`, optional `imageUrl`, `status`, and `evidence[]`).
- **Private identifying details** (`ReportDraft.privateDetails` in [src/components/foundigo/report-form.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/components/foundigo/report-form.tsx)) are:
  - Stored solely in React component state while `/report` is open (never saved to `localStorage`, `sessionStorage`, or cookies).
  - Masked in the Step 5 draft review (`"Included privately · hidden from review"`).
- **Fail-closed verification**: `/verification/$id` ([src/components/foundigo/status.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/components/foundigo/status.tsx)) keeps its answer input and submit button `disabled` so private answers are never collected without an active backend verification endpoint.

---

## 2. Input & Image Upload Validation

- **Client-side validation (`src/lib/foundigo.ts`)**:
  - `validateStep()` enforces report type, non-empty trimmed `name` & `description`, `category`, `location`, and non-future `date`.
  - `validateImage()` restricts uploads to `image/jpeg`, `image/png`, and `image/webp` up to `5 MB` (`5 * 1024 * 1024` bytes).
- **Client-side limitation**: Browser MIME checks and `max` date attributes are UX guards only. The backend **must** perform authoritative validation, magic-byte inspection, image re-encoding/EXIF metadata stripping (e.g., GPS location tags), and rate limiting.

---

## 3. Session Management & Authentication Limitations

- **Current state**: No user authentication or browser-session identity is connected in this frontend (`reports.index.tsx` displays `SESSION-BASED ACCESS · PENDING CONNECTION`).
- **Required before backend integration**:
  - Confirm how the separate backend issues and validates anonymous session tokens/cookies (`HttpOnly`, `Secure`, `SameSite`).
  - Verify CORS policy if the frontend and backend run on different origins (`credentials: "include"` vs explicit origin allowlist—never wildcard `*` with credentials).
  - Verify authorization rules on `GET /api/reports/[id]`, `GET /api/reports/[id]/image`, `/verification/$id`, and `/recovery/$id` so private details cannot be enumerated by ID guessing.

---

## 4. Secret Management & Environment Hygiene

- Only one environment variable exists in [.env.example](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/.env.example): `VITE_FOUNDIGO_API_BASE_URL` (public API origin).
- **Rule**: Never put database credentials, Gemini API keys, service-account JSON files, or signing secrets in `VITE_*` variables or client code.
- [.gitignore](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/.gitignore) ignores `.env`, `.env.*` (except `!.env.example`), `*.pem`, `*.key`, `*service-account*.json`, `node_modules`, `.output`, and `.wrangler/`.

---

## 5. Server Middleware & Safe Rendering

- **CSRF protection**: [src/start.ts](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/start.ts) enables `createCsrfMiddleware` for `serverFn` requests.
- **Error isolation**: [src/lib/error-page.ts](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/lib/error-page.ts) renders a static 500 HTML page without interpolating raw error messages or stack traces into the browser response. [src/lib/error-capture.ts](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/lib/error-capture.ts) logs stacks server-side only; no user PII is logged by frontend routes.
- **HTML rendering**: Active FOUNDIGO routes and components do not use `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `document.write`. (An unused shadcn template file, [src/components/ui/chart.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/components/ui/chart.tsx), uses `dangerouslySetInnerHTML` for Recharts CSS variables and is not imported by any route.)

---

## 6. Known Risks & Open Items

1. **Unconnected backend security**: Backend rate limiting, file scanning, EXIF stripping, session hijacking protection, and authorization checks cannot be audited in this frontend repository alone.
2. **External Google Fonts stylesheet**: Loaded from `fonts.googleapis.com` in [src/routes/__root.tsx](file:///c:/Users/harsh/Downloads/foundigo-campus-compass/src/routes/__root.tsx); if strict CSP is enforced in production, allow `fonts.googleapis.com` and `fonts.gstatic.com` or self-host the fonts.
