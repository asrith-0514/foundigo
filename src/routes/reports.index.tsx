import { z } from "zod";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Plus, Info, Files } from "lucide-react";
import { myReportsOptions, pageHead } from "@/lib/foundigo";
import {
  EmptyState,
  IntegrationNotice,
  ItemCard,
  PageHeading,
  SignInRequiredNotice,
} from "@/components/foundigo/shared";

export const Route = createFileRoute("/reports/")({
  validateSearch: z.object({ type: z.string().optional() }),
  head: () => pageHead("My reports", "Keep track of the items you have lost or found on campus."),
  loader: ({ context }) => context.queryClient.ensureQueryData(myReportsOptions),
  component: Reports,
});

function Reports() {
  const {
    data: { items, status },
  } = useSuspenseQuery(myReportsOptions);
  const { type } = Route.useSearch();
  const navigate = Route.useNavigate();

  const normalizedFilter = (type ?? "All").toLowerCase();
  const visible = items.filter(
    (item) => normalizedFilter === "all" || item.type === normalizedFilter,
  );

  return (
    <div className="page-shell reports-shell">
      <PageHeading
        eyebrow="YOUR LITTLE CAMPUS TRAIL"
        title="My reports."
        description="Your lost things, your lucky finds, and every comeback story in between."
      >
        <Link to="/report" className="button primary">
          <Plus size={18} />
          New report
        </Link>
      </PageHeading>
      <div className="reports-toolbar">
        <div className="filter-tabs report-tabs" aria-label="Filter my reports">
          {["All", "Lost", "Found"].map((value) => (
            <button
              key={value}
              className={(type ?? "All") === value ? "selected" : ""}
              onClick={() => navigate({ search: { type: value } })}
            >
              {value}
            </button>
          ))}
        </div>
        <span className="micro-label">
          {status === "ready"
            ? "GOOGLE ACCOUNT · ACTIVE"
            : status === "unauthenticated"
              ? "GOOGLE SIGN-IN · REQUIRED"
              : "SESSION-BASED ACCESS · PENDING CONNECTION"}
        </span>
      </div>
      <IntegrationNotice status={status === "unauthenticated" ? "ready" : status} />
      {status === "unauthenticated" ? (
        <SignInRequiredNotice context="viewing your submitted reports" />
      ) : null}
      {visible.length ? (
        <motion.div className="items-grid" layout>
          {visible.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </motion.div>
      ) : (
        <motion.div className="large-empty reports-empty" layout>
          <div className="reports-empty-index" aria-hidden="true">
            <Files size={30} />
            <span>YOUR REPORTS / {String(visible.length).padStart(2, "0")}</span>
          </div>
          <EmptyState kind="reports" />
        </motion.div>
      )}
      <div className="session-note">
        <Info size={18} />
        <p>
          {status === "ready"
            ? "Your reports are linked to your verified Google account via a secure HttpOnly session cookie."
            : status === "unauthenticated"
              ? "Sign in with Google to view or manage reports linked to your account."
              : "No report identity or browser-session access has been connected. Your reports are not saved in this browser. Access rules will follow the service once configured."}
        </p>
      </div>
    </div>
  );
}
