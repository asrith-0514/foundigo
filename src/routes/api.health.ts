import { createFileRoute } from "@tanstack/react-router";
import { handleHealth } from "@/server/handlers.server";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: () => handleHealth(),
    },
  },
});
