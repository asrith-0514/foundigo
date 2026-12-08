import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/foundigo";
import { ReportForm } from "@/components/foundigo/report-form";
export const Route = createFileRoute("/report")({
  validateSearch: zodValidator(z.object({ type: z.string().optional() })),
  head: () =>
    pageHead(
      "Report an item",
      "Lost something? Found something? Prepare a campus report in five simple steps.",
    ),
  component: Report,
});
function Report() {
  const { type } = Route.useSearch();
  return <ReportForm initialType={type} />;
}
