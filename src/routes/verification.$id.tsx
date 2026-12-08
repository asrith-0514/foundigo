import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/foundigo";
import { StatusPage } from "@/components/foundigo/status";

export const Route = createFileRoute("/verification/$id")({
  head: () =>
    pageHead(
      "Ownership verification",
      "Review private ownership verification instructions and current availability.",
    ),
  component: VerificationRoute,
});

function VerificationRoute() {
  const { id } = Route.useParams();
  return <StatusPage matchId={id} />;
}
