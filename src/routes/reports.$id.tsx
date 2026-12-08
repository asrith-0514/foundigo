import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { pageHead, reportDetailOptions } from "@/lib/foundigo";
import { EmptyState, IntegrationNotice, ItemCard, PageHeading } from "@/components/foundigo/shared";

export const Route = createFileRoute("/reports/$id")({
  head: () =>
    pageHead("Report details", "Review the details and recovery status of a campus report."),
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(reportDetailOptions(params.id)),
  component: Detail,
});

function Detail() {
  const { id } = Route.useParams();
  const {
    data: { item, status, relatedMatchId },
  } = useSuspenseQuery(reportDetailOptions(id));

  return (
    <div className="page-shell report-detail-shell">
      <Link to="/reports" className="text-link back-link">
        <ArrowLeft size={16} />
        Back to my reports
      </Link>
      <PageHeading
        eyebrow="THE STORY SO FAR"
        title="Report details."
        description="Item details, photos, and status come from the report service—never from invented placeholder records."
      />
      <IntegrationNotice status={status === "not_found" ? "ready" : status} />
      {item ? (
        <div className="report-detail-layout">
          <ItemCard item={item} variant="featured" />
          <div className="content-card">
            <span className="micro-label">PUBLIC REPORT STATUS</span>
            <h2>{item.status}</h2>
            <p>
              This view contains only public report fields. Private identifying details are never
              included in this summary.
            </p>
          </div>
        </div>
      ) : (
        <div className="large-empty">
          <EmptyState kind="reports" />
        </div>
      )}
      {relatedMatchId ? (
        <Link to="/recovery/$id" params={{ id: relatedMatchId }} className="button outlined">
          View recovery information
          <ArrowRight size={16} />
        </Link>
      ) : (
        <Link to="/matches" className="button outlined">
          Check matches &amp; verification
          <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}
