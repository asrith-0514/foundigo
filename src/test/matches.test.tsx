import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MatchCard } from "@/components/foundigo/shared";
import type { PublicMatch } from "@/lib/foundigo";
import { renderAppAt } from "./test-utils";

const sampleMatch: PublicMatch = {
  id: "match-1",
  lost: {
    id: "lost-1",
    name: "Violet Wireless Earbuds",
    category: "Electronics",
    type: "lost",
    date: "2026-02-14",
    location: "Library",
    status: "Open",
  },
  found: {
    id: "found-1",
    name: "Earbuds Charging Case",
    category: "Electronics",
    type: "found",
    date: "2026-02-14",
    location: "Library",
    status: "Open",
  },
  evidence: ["Matching category: Electronics", "Same campus zone: Library"],
};

describe("Matches and Verification routes", () => {
  it("renders empty match state and golden rule notice on /matches", async () => {
    await renderAppAt("/matches");

    expect(
      screen.getByRole("heading", { name: /could this be your comeback\?/i }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/a match is a lead, not proof of ownership\./i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/your next reunion starts with a report\./i)).toBeInTheDocument();
    expect(screen.getByText(/campus connection pending\./i)).toBeInTheDocument();
  });

  it("renders unavailable match detail view without invented scores on /matches/$id", async () => {
    await renderAppAt("/matches/match-1");

    expect(
      screen.getByRole("heading", { name: /every comeback starts with a clue\./i }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/report not available/i)).toHaveLength(2);
    expect(screen.getByText(/no clues to review yet\./i)).toBeInTheDocument();
    expect(
      screen.getByText(/we won’t invent a score or expose private identifiers\./i),
    ).toBeInTheDocument();

    const verifyLink = screen.getByRole("link", { name: /about ownership verification/i });
    expect(verifyLink).toHaveAttribute("href", "/verification/match-1");
  });

  it("renders MatchCard evidence without fabricating confidence scores or ownership claims", async () => {
    const root = createRootRoute();
    const indexRoute = createRoute({
      getParentRoute: () => root,
      path: "/",
      component: () => <MatchCard match={sampleMatch} featured />,
    });
    const detailRoute = createRoute({
      getParentRoute: () => root,
      path: "/matches/$id",
      component: () => null,
    });
    const router = createRouter({
      routeTree: root.addChildren([indexRoute, detailRoute]),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await router.load();

    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Violet Wireless Earbuds")).toBeInTheDocument();
    expect(screen.getByText("Earbuds Charging Case")).toBeInTheDocument();
    expect(screen.getByText("Matching category: Electronics")).toBeInTheDocument();
    expect(screen.getByText("Same campus zone: Library")).toBeInTheDocument();
    expect(screen.getByText("Needs review")).toBeInTheDocument();
    expect(screen.getByText("A lead, not proof of ownership.")).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    expect(screen.queryByText(/confidence/i)).not.toBeInTheDocument();
  });

  it("keeps verification input and submit button disabled on /verification/$id", async () => {
    await renderAppAt("/verification/match-1");

    expect(screen.getByRole("heading", { name: /your thing\. your proof\./i })).toBeInTheDocument();
    expect(screen.getByText(/verification is not available yet\./i)).toBeInTheDocument();
    expect(screen.getByLabelText(/private ownership question/i)).toBeDisabled();
    expect(screen.getByRole("button", { name: /submit for verification/i })).toBeDisabled();
  });
});
