import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Search, Sparkles, ShieldCheck } from "lucide-react";
import { feedOptions, pageHead } from "@/lib/foundigo";
import { IntegrationNotice, MatchCard, PageHeading } from "@/components/foundigo/shared";

export const Route = createFileRoute("/matches/$id")({
  head: () =>
    pageHead(
      "Review a match",
      "Compare lost and found reports, review evidence, and verify ownership privately.",
    ),
  loader: ({ context }) => context.queryClient.ensureQueryData(feedOptions),
  component: MatchDetail,
});

function MatchDetail() {
  const { id } = Route.useParams();
  const {
    data: { matches, status },
  } = useSuspenseQuery(feedOptions);
  const match = matches.find((candidate) => candidate.id === id);

  return (
    <div className="page-shell match-detail-shell">
      <Link to="/matches" className="text-link back-link">
        <ArrowLeft size={16} />
        Back to matches
      </Link>
      <PageHeading
        eyebrow="A LEAD, NOT A PROMISE"
        title="Every comeback starts with a clue."
        description="Compare the reports and review real evidence before taking the next step."
      />
      <IntegrationNotice status={status} />
      {match ? (
        <MatchCard match={match} featured />
      ) : (
        <div className="comparison-grid">
          {["Lost report", "Found report"].map((label, index) => (
            <article className="comparison-card" key={label}>
              <div className="comparison-card-label">
                <span className={`badge ${index ? "found" : "lost"}`}>{label}</span>
                <span className="micro-label">0{index + 1}</span>
              </div>
              <div className="comparison-empty">
                <span className="comparison-empty-icon">
                  {index ? <Sparkles size={48} /> : <Search size={48} />}
                </span>
                <h3>Report not available</h3>
                <p>Item details and images need to be retrieved from the existing service.</p>
              </div>
            </article>
          ))}
          <span className="comparison-connector" aria-hidden="true">
            <Sparkles size={20} />
          </span>
        </div>
      )}
      {!match && (
        <div className="content-card">
          <span className="micro-label">MATCHING EVIDENCE</span>
          <h2>No clues to review yet.</h2>
          <p>
            No evidence is available for this match. We won’t invent a score or expose private
            identifiers.
          </p>
        </div>
      )}
      <div className="match-notice">
        <span className="match-notice-icon">
          <ShieldCheck size={24} />
        </span>
        <div>
          <strong>A match is a lead, not proof of ownership.</strong>
          <p>Matching and ownership verification are separate steps.</p>
        </div>
      </div>
      <Link to="/verification/$id" params={{ id }} className="button outlined">
        About ownership verification
        <ArrowRight size={16} />
      </Link>
    </div>
  );
}
