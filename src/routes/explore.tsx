import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CalendarDays, MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import { categories, locations, feedOptions, pageHead } from "@/lib/foundigo";
import { EmptyState, IntegrationNotice, PageHeading, ItemCard } from "@/components/foundigo/shared";

export const Route = createFileRoute("/explore")({
  validateSearch: zodValidator(
    z.object({
      q: z.string().optional(),
      type: z.string().optional(),
      category: z.string().optional(),
      location: z.string().optional(),
      date: z.string().optional(),
    }),
  ),
  head: () =>
    pageHead(
      "Explore items",
      "A little campus detective work. Explore lost and found items by category, location, and date.",
    ),
  loader: ({ context }) => context.queryClient.ensureQueryData(feedOptions),
  pendingComponent: ExploreSkeleton,
  errorComponent: ExploreError,
  component: Explore,
});

function ExploreSkeleton() {
  return (
    <div className="page-shell" aria-label="Loading campus items" aria-busy="true">
      <div className="skeleton skeleton-heading" />
      <div className="skeleton skeleton-search" />
      <div className="skeleton-grid">
        {[0, 1, 2].map((item) => (
          <div className="skeleton skeleton-card" key={item} />
        ))}
      </div>
    </div>
  );
}

function ExploreError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="page-shell">
      <div className="status-card">
        <span className="status-main-icon">
          <AlertCircle size={42} />
        </span>
        <h1>The campus feed didn’t load.</h1>
        <p>
          {error instanceof Error && error.message
            ? error.message
            : "Something interrupted the search. Your filters are still here."}
        </p>
        <button
          className="button primary"
          onClick={() => {
            router.invalidate();
            reset();
          }}
        >
          Try the search again
        </button>
      </div>
    </div>
  );
}

function Explore() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const {
    data: { items },
  } = useSuspenseQuery(feedOptions);
  const filtered = Boolean(
    search.q || search.category || search.location || search.date || search.type,
  );
  const visible = items.filter(
    (item) =>
      (!search.type || item.type === search.type) &&
      (!search.category || item.category === search.category) &&
      (!search.location || item.location === search.location) &&
      (!search.date || item.date === search.date) &&
      (!search.q || item.name.toLowerCase().includes(search.q.toLowerCase())),
  );

  return (
    <div className="page-shell explore-shell">
      <PageHeading
        eyebrow="CAMPUS DETECTIVE MODE"
        title="Let’s find your thing."
        description="Search the real campus feed by the details you remember. Every clue helps narrow the story."
      />
      <motion.div
        className="explore-tools"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <label className="search-field">
          <span className="search-icon">
            <Search size={22} />
          </span>
          <span className="search-input-wrap">
            <span className="micro-label">WHAT ARE WE LOOKING FOR?</span>
            <input
              aria-label="Search items"
              placeholder="Headphones, a blue backpack, your favourite bottle…"
              value={search.q ?? ""}
              onChange={(event) =>
                navigate({ search: (previous) => ({ ...previous, q: event.target.value }) })
              }
            />
          </span>
          {search.q && (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear search"
              onClick={() => navigate({ search: (previous) => ({ ...previous, q: "" }) })}
            >
              <X size={17} />
            </button>
          )}
        </label>
        <div className="explore-filter-line">
          <div className="filter-tabs" aria-label="Report type filter">
            {["All items", "Lost", "Found"].map((value, index) => (
              <button
                className={(search.type ?? "") === ["", "lost", "found"][index] ? "selected" : ""}
                key={value}
                onClick={() =>
                  navigate({
                    search: (previous) => ({ ...previous, type: ["", "lost", "found"][index] }),
                  })
                }
              >
                {value}
              </button>
            ))}
          </div>
          <span className="results-count">
            <strong>{String(visible.length).padStart(2, "0")}</strong>{" "}
            {visible.length === 1 ? "ITEM" : "ITEMS"} IN VIEW
          </span>
        </div>
        <div className="filters-row">
          <span className="filter-label">
            <SlidersHorizontal size={16} /> REFINE
          </span>
          <select
            aria-label="Category filter"
            value={search.category ?? ""}
            onChange={(event) =>
              navigate({ search: (previous) => ({ ...previous, category: event.target.value }) })
            }
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
          <label className="filter-control">
            <MapPin size={14} />
            <select
              aria-label="Location filter"
              value={search.location ?? ""}
              onChange={(event) =>
                navigate({ search: (previous) => ({ ...previous, location: event.target.value }) })
              }
            >
              <option value="">All campus locations</option>
              {locations.map((location) => (
                <option key={location}>{location}</option>
              ))}
            </select>
          </label>
          <label className="filter-control">
            <CalendarDays size={14} />
            <input
              aria-label="Date filter"
              type="date"
              value={search.date ?? ""}
              onChange={(event) =>
                navigate({ search: (previous) => ({ ...previous, date: event.target.value }) })
              }
            />
          </label>
          {filtered && (
            <button className="text-link clear-filters" onClick={() => navigate({ search: {} })}>
              Clear all
              <X size={15} />
            </button>
          )}
        </div>
      </motion.div>
      <IntegrationNotice />
      {visible.length ? (
        <motion.div className="items-grid" layout>
          <AnimatePresence mode="popLayout">
            {visible.map((item, index) => (
              <ItemCard
                key={item.id}
                item={item}
                variant={index === 0 && !filtered ? "featured" : "standard"}
              />
            ))}
          </AnimatePresence>
        </motion.div>
      ) : (
        <motion.div
          className="large-empty"
          layout
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <EmptyState filtered={filtered} />
        </motion.div>
      )}
    </div>
  );
}
