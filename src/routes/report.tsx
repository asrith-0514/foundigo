import { z } from "zod";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { authSessionOptions, pageHead } from "@/lib/foundigo";
import { ReportForm } from "@/components/foundigo/report-form";
export const Route = createFileRoute("/report")({
  validateSearch: z.object({ type: z.string().optional() }),
  head: () =>
    pageHead(
      "Report an item",
      "Lost something? Found something? Prepare a campus report in five simple steps.",
    ),
  component: Report,
});
function Report() {
  const { type } = Route.useSearch();
  const { data: authState } = useQuery(authSessionOptions);
  const authRequired = authState?.status === "ready" && !authState.authenticated;
  return <ReportForm initialType={type} authRequired={authRequired} />;
}
