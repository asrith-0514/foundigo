import { createFileRoute } from "@tanstack/react-router";
import { handleConfirmMatchRecovery } from "@/server/handlers.server";

export const Route = createFileRoute("/api/matches/$id/recovery")({
  server: {
    handlers: {
      POST: ({ request, params }) => handleConfirmMatchRecovery(request, params.id),
    },
  },
});
