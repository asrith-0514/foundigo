## FOUNDIGO architecture
- Keep the original backend separate; this project is a TanStack Start frontend, so never recreate the Next.js matching engine or anonymous repository.
- All external integration belongs in `src/lib/foundigo.ts`; inspect actual external schemas before implementing requests to avoid invented contracts or private data leaks.
- `VITE_FOUNDIGO_API_BASE_URL` is the configurable public API origin; never attempt the user's local port or silently use demo data.
- Shared FOUNDIGO presentation is in `src/components/foundigo`; route modules own metadata, URL filters and initial Query loading to preserve navigation and SSR.
- Public item and match presentation models contain only public fields; private draft details must never be rendered in public summaries.
- Use semantic oklch tokens in `src/styles.css` for both themes; retain reduced-motion support and mobile bottom navigation for the campus design.
