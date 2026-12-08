import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/foundigo";
import { StatusPage } from "@/components/foundigo/status";
export const Route = createFileRoute("/recovery/$id")({
  head: () =>
    pageHead(
      "Recovery confirmation",
      "Review safe handover guidance and confirmed recovery status.",
    ),
  component: () => <StatusPage recovery />,
});
