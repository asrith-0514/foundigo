import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderAppAt } from "./test-utils";

describe("Reports and Recovery routes", () => {
  it("displays report type tabs, empty state, and pending session access notice on /reports", async () => {
    await renderAppAt("/reports");

    expect(screen.getByRole("heading", { name: /my reports\./i })).toBeInTheDocument();
    expect(screen.getByText(/session-based access · pending connection/i)).toBeInTheDocument();
    expect(
      screen.getByText(/no report identity or browser-session access has been connected\./i),
    ).toBeInTheDocument();
    expect(screen.getByText("YOUR REPORTS / 00")).toBeInTheDocument();
    expect(screen.getByText(/your comeback stories will live here\./i)).toBeInTheDocument();

    const allTab = screen.getByRole("button", { name: /^all$/i });
    const lostTab = screen.getByRole("button", { name: /^lost$/i });
    const foundTab = screen.getByRole("button", { name: /^found$/i });

    expect(allTab).toHaveClass("selected");
    fireEvent.click(lostTab);
    await waitFor(() => {
      expect(lostTab).toHaveClass("selected");
    });
    fireEvent.click(foundTab);
    await waitFor(() => {
      expect(foundTab).toHaveClass("selected");
    });
  });

  it("shows unavailable state and recovery link on /reports/$id when record is absent", async () => {
    await renderAppAt("/reports/report-123");

    expect(screen.getByRole("heading", { name: /report details\./i })).toBeInTheDocument();
    expect(screen.getByText(/your comeback stories will live here\./i)).toBeInTheDocument();
    const recoveryLink = screen.getByRole("link", { name: /view recovery information/i });
    expect(recoveryLink).toHaveAttribute("href", "/recovery/report-123");
  });

  it("keeps recovery confirmation disabled while backend endpoint is pending", async () => {
    await renderAppAt("/recovery/report-123");

    expect(screen.getByRole("heading", { name: /bring it home\. safely\./i })).toBeInTheDocument();
    expect(screen.getByText(/recovery is not confirmed\./i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /confirm recovery/i })).toBeDisabled();
  });
});
