import { createFileRoute } from "@tanstack/react-router";
import { feedOptions, pageHead } from "@/lib/foundigo";
import { Home } from "@/components/foundigo/home";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Lost things. Found people.",
      "A little campus detective work can bring your belongings back. Report lost items, find potential matches, and make a comeback.",
    ),
  loader: ({ context }) => context.queryClient.ensureQueryData(feedOptions),
  component: Home,
});
