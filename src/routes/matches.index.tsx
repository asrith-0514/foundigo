import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Search, ShieldCheck, Sparkles } from "lucide-react";
import { feedOptions, pageHead } from "@/lib/foundigo";
import {
  EmptyState,
  IntegrationNotice,
  MatchCard,
  PageHeading,
  SignInRequiredNotice,
} from "@/components/foundigo/shared";

export const Route = createFileRoute("/matches/")({
  head: () =>
    pageHead(
      "My matches",
      "Review real potential matches and their evidence. A match is a lead, not proof of ownership.",
    ),
  loader: ({ context }) => context.queryClient.ensureQueryData(feedOptions),
  component: Matches,
});

function Matches() {
  const {
    data: { matches, status, matchesAuthRequired },
  } = useSuspenseQuery(feedOptions);

  return (
    <div className="page-shell matches-shell">
      <PageHeading
        eyebrow="CONNECTING THE LITTLE DOTS"
        title="Could this be your comeback?"
        description="Compare real leads, review the public evidence, and keep ownership verification where it belongs: private."
      >
        <Link to="/report" search={{ type: "lost" }} className="button primary">
          <Search size={18} />
          Report a lost item
        </Link>
      </PageHeading>
      <div className="match-notice">
        <span className="match-notice-icon">
          <ShieldCheck size={25} />
        </span>
        <div>
          <span className="micro-label">THE GOLDEN RULE</span>
          <strong>A match is a lead, not proof of ownership.</strong>
          <p>Review the evidence, then verify ownership privately before arranging a handover.</p>
        </div>
        <Sparkles className="match-notice-spark" size={24} />
      </div>
      <IntegrationNotice status={status} />
      {matchesAuthRequired ? (
        <SignInRequiredNotice context="viewing personal matches and verification leads" />
      ) : null}
      {matches.length ? (
        <div className="matches-grid">
          {matches.map((match, index) => (
            <MatchCard key={match.id} match={match} featured={index === 0} />
          ))}
        </div>
      ) : (
        <div className="large-empty matches-empty">
          <div className="match-empty-visual" aria-hidden="true">
            <span className="match-empty-lost">LOST</span>
            <span className="match-empty-line" />
            <span className="match-empty-found">FOUND</span>
          </div>
          <EmptyState kind="matches" />
        </div>
      )}
    </div>
  );
}
