import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { renderAppAt } from "./test-utils";

describe("Navigation and accessibility", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.add("dark");
  });

  it.each([
    { path: "/", heading: /your lost things deserve a comeback\./i },
    { path: "/explore", heading: /let’s find your thing\./i },
    { path: "/report", heading: /let’s start a comeback\./i },
    { path: "/reports", heading: /my reports\./i },
    { path: "/matches", heading: /could this be your comeback\?/i },
    { path: "/privacy", heading: /kindness, with a little caution\./i },
  ])("loads route $path cleanly", async ({ path, heading }) => {
    await renderAppAt(path);
    expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
  });

  it("renders 404 page for unknown routes", async () => {
    await renderAppAt("/does-not-exist");
    expect(screen.getByRole("heading", { level: 1, name: "404" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to foundigo/i })).toHaveAttribute("href", "/");
  });

  it("navigates across desktop navigation links and renders usable mobile navigation", async () => {
    await renderAppAt("/");

    const desktopNav = screen.getByRole("navigation", { name: /main navigation/i });
    fireEvent.click(within(desktopNav).getByRole("link", { name: /explore/i }));
    expect(
      await screen.findByRole("heading", { level: 1, name: /let’s find your thing\./i }),
    ).toBeInTheDocument();

    fireEvent.click(within(desktopNav).getByRole("link", { name: /^report$/i }));
    expect(
      await screen.findByRole("heading", { level: 1, name: /let’s start a comeback\./i }),
    ).toBeInTheDocument();

    const mobileNav = screen.getByRole("navigation", { name: /mobile navigation/i });
    expect(within(mobileNav).getByRole("link", { name: /home/i })).toHaveAttribute("href", "/");
    expect(within(mobileNav).getByRole("link", { name: /explore/i })).toHaveAttribute(
      "href",
      "/explore",
    );
    expect(within(mobileNav).getByRole("link", { name: /^report$/i })).toHaveAttribute(
      "href",
      "/report",
    );
    expect(within(mobileNav).getByRole("link", { name: /reports/i })).toHaveAttribute(
      "href",
      "/reports",
    );
    expect(within(mobileNav).getByRole("link", { name: /matches/i })).toHaveAttribute(
      "href",
      "/matches",
    );
  });

  it("provides skip link, main landmark, and local hero collage asset", async () => {
    await renderAppAt("/");

    const skipLink = screen.getByRole("link", { name: /skip to content/i });
    expect(skipLink).toHaveAttribute("href", "#main-content");
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");

    const heroImage = screen.getByAltText(
      /a coral backpack, violet headphones, yellow wallet and keys floating together/i,
    );
    expect(heroImage).toHaveAttribute("src", "/campus-collage-fallback.svg");
  });

  it("toggles between dark and light themes and persists preference", async () => {
    await renderAppAt("/");

    const toggle = screen.getByRole("button", { name: /switch to light theme/i });
    expect(toggle).not.toBeDisabled();
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    fireEvent.click(toggle);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("foundigo-theme")).toBe("light");
    expect(screen.getByRole("button", { name: /switch to dark theme/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /switch to dark theme/i }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("foundigo-theme")).toBe("dark");
  });

  it("exposes keyboard-focusable controls across interactive views", async () => {
    await renderAppAt("/report");

    const lostCard = screen.getByRole("button", { name: /i lost something/i });
    lostCard.focus();
    expect(lostCard).toHaveFocus();
    fireEvent.keyDown(lostCard, { key: "Enter", code: "Enter" });
    fireEvent.click(lostCard);
    expect(lostCard).toHaveAttribute("aria-pressed", "true");

    const continueBtn = screen.getByRole("button", { name: /continue/i });
    continueBtn.focus();
    expect(continueBtn).toHaveFocus();
  });
});
