import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { feedOptions, type PublicItem } from "@/lib/foundigo";
import { createTestQueryClient, renderAppAt } from "./test-utils";

const sampleUiItems: PublicItem[] = [
  {
    id: "item-1",
    name: "Cobalt Headphones",
    category: "Electronics",
    type: "lost",
    date: "2026-02-10",
    location: "Library",
    status: "Open",
  },
  {
    id: "item-2",
    name: "Canvas Tote Bag",
    category: "Bags",
    type: "found",
    date: "2026-02-12",
    location: "Cafeteria",
    status: "Open",
  },
];

describe("Explore route", () => {
  it("renders unavailable integration banner and empty state when backend is disconnected", async () => {
    await renderAppAt("/explore");

    expect(screen.getByText(/campus connection pending\./i)).toBeInTheDocument();
    expect(screen.getByText("OFFLINE")).toBeInTheDocument();
    expect(screen.getByText(/the campus feed is ready for real stories\./i)).toBeInTheDocument();
    expect(screen.getByText(/items in view/i)).toHaveTextContent("00 ITEMS IN VIEW");
  });

  it("filters items by search query, type, category, location, date, and clears filters", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(feedOptions.queryKey, {
      status: "unavailable",
      items: sampleUiItems,
      matches: [],
      message: "Test presentation data",
    });

    await renderAppAt("/explore", queryClient);

    expect(screen.getByText("Cobalt Headphones")).toBeInTheDocument();
    expect(screen.getByText("Canvas Tote Bag")).toBeInTheDocument();
    expect(screen.getByText(/items in view/i)).toHaveTextContent("02 ITEMS IN VIEW");

    // Search filter
    fireEvent.change(screen.getByLabelText(/search items/i), {
      target: { value: "headphones" },
    });
    await waitFor(() => {
      expect(screen.queryByText("Canvas Tote Bag")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Cobalt Headphones")).toBeInTheDocument();

    // Clear search
    fireEvent.click(await screen.findByRole("button", { name: /clear search/i }));
    expect(await screen.findByText("Canvas Tote Bag")).toBeInTheDocument();

    // Type tab filter
    fireEvent.click(screen.getByRole("button", { name: /^found$/i }));
    await waitFor(() => {
      expect(screen.queryByText("Cobalt Headphones")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Canvas Tote Bag")).toBeInTheDocument();

    // Category mismatch yields filtered empty state
    fireEvent.change(screen.getByLabelText(/category filter/i), {
      target: { value: "Electronics" },
    });
    expect(await screen.findByText(/no clues here\. try another angle\./i)).toBeInTheDocument();

    // Clear all restores items
    fireEvent.click(screen.getByRole("button", { name: /clear all/i }));
    expect(await screen.findByText("Cobalt Headphones")).toBeInTheDocument();
    expect(screen.getByText("Canvas Tote Bag")).toBeInTheDocument();

    // Location and date filters
    fireEvent.change(screen.getByLabelText(/location filter/i), {
      target: { value: "Cafeteria" },
    });
    fireEvent.change(screen.getByLabelText(/date filter/i), {
      target: { value: "2026-02-12" },
    });
    await waitFor(() => {
      expect(screen.queryByText("Cobalt Headphones")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Canvas Tote Bag")).toBeInTheDocument();
  });

  it("renders the error boundary UI when feed loading fails", async () => {
    const spy = vi
      .spyOn(feedOptions, "queryFn")
      .mockRejectedValueOnce(new Error("Feed endpoint unreachable") as never);

    try {
      await renderAppAt("/explore");

      expect(await screen.findByText(/the campus feed didn’t load\./i)).toBeInTheDocument();
      expect(screen.getByText("Feed endpoint unreachable")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /try the search again/i })).toBeInTheDocument();
    } finally {
      spy.mockRestore();
    }
  });
});
