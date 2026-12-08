import { createFileRoute } from "@tanstack/react-router";
import { handleListMatches } from "@/server/handlers.server";

export const Route = createFileRoute("/api/matches/")({
  server: {
    handlers: {
      GET: ({ request }) => handleListMatches(request),
    },
  },
});
