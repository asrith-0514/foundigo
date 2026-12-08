import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Plus, Info, Files } from "lucide-react";
import { feedOptions, pageHead } from "@/lib/foundigo";
import { EmptyState, IntegrationNotice, PageHeading } from "@/components/foundigo/shared";

export const Route = createFileRoute("/reports/")({
  validateSearch: zodValidator(z.object({ type: z.string().optional() })),
  head: () => pageHead("My reports", "Keep track of the items you have lost or found on campus."),
  loader: ({ context }) => context.queryClient.ensureQueryData(feedOptions),
  component: Reports,
});

function Reports() {
  useSuspenseQuery(feedOptions);
  const { type } = Route.useSearch();
  const navigate = Route.useNavigate();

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
        <span className="micro-label">SESSION-BASED ACCESS · PENDING CONNECTION</span>
      </div>
      <IntegrationNotice />
      <motion.div className="large-empty reports-empty" layout>
        <div className="reports-empty-index" aria-hidden="true">
          <Files size={30} />
          <span>YOUR REPORTS / 00</span>
        </div>
        <EmptyState kind="reports" />
      </motion.div>
      <div className="session-note">
        <Info size={18} />
        <p>
          No report identity or browser-session access has been connected. Your reports are not
          saved in this browser. Access rules will follow the existing service once integrated.
        </p>
      </div>
    </div>
  );
}
