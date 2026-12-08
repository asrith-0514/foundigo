import { createFileRoute } from "@tanstack/react-router";
import { handleGetReportImage } from "@/server/handlers.server";

export const Route = createFileRoute("/api/reports/$id/image")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleGetReportImage(request, params.id),
    },
  },
});
