import { createFileRoute } from "@tanstack/react-router";
import {
  handleGetMatchVerification,
  handleSubmitMatchVerification,
} from "@/server/handlers.server";

export const Route = createFileRoute("/api/matches/$id/verification")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleGetMatchVerification(request, params.id),
      POST: ({ request, params }) => handleSubmitMatchVerification(request, params.id),
    },
  },
});
