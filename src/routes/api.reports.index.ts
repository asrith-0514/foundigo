import { createFileRoute } from "@tanstack/react-router";
import { handleCreateReport, handleListReports } from "@/server/handlers.server";

export const Route = createFileRoute("/api/reports/")({
  server: {
    handlers: {
      GET: ({ request }) => handleListReports(request),
      POST: ({ request }) => handleCreateReport(request),
    },
  },
});
