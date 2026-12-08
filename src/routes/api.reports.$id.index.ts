import { createFileRoute } from "@tanstack/react-router";
import { handleGetReportById } from "@/server/handlers.server";

export const Route = createFileRoute("/api/reports/$id/")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleGetReportById(request, params.id),
    },
  },
});
