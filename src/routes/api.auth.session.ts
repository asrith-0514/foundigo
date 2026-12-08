import { createFileRoute } from "@tanstack/react-router";
import { handleCreateAuthSession, handleGetAuthSession } from "@/server/handlers.server";

export const Route = createFileRoute("/api/auth/session")({
  server: {
    handlers: {
      GET: ({ request }) => handleGetAuthSession(request),
      POST: ({ request }) => handleCreateAuthSession(request),
    },
  },
});
