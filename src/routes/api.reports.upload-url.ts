import { createFileRoute } from "@tanstack/react-router";
import { handleCreateUploadUrl } from "@/server/handlers.server";

export const Route = createFileRoute("/api/reports/upload-url")({
  server: {
    handlers: {
      POST: ({ request }) => handleCreateUploadUrl(request),
    },
  },
});
