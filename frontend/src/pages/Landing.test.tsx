import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import FlowLines from "../components/FlowLines";
import Landing from "./Landing";

const ribbonState = vi.hoisted(() => ({ shouldThrow: false }));

vi.mock("../components/RibbonGlow", () => ({
  default: () => {
    if (ribbonState.shouldThrow) {
      throw new Error("Chunk load failed");
    }
    return <div data-testid="ribbon-glow" />;
  }
}));

describe("Landing", () => {
  afterEach(() => {
    ribbonState.shouldThrow = false;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lets a signed-in user return to the workspace", () => {
    render(
      <MemoryRouter>
        <Landing authenticated />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: /go to your workspace/i })).toHaveAttribute(
      "href",
      "/app"
    );
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("link", { name: /open workspace/i })).toHaveAttribute(
      "href",
      "/app"
    );
  });

  it("offers account creation and a header sign-in CTA to a visitor", () => {
    render(
      <MemoryRouter>
        <Landing authenticated={false} />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: /get started/i })).toHaveAttribute("href", "/register");
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("link", { name: /sign in/i })).toHaveAttribute(
      "href",
      "/login"
    );
  });

  it("keeps the mobile header CTA visible and avoids overflow: hidden on the page root", () => {
    const css = readFileSync(resolve(import.meta.dirname, "landing.css"), "utf8");
    const mobileBlock = css.slice(css.indexOf("@media (max-width: 560px)"));
    expect(mobileBlock).not.toMatch(/\.landing-signin\s*\{[^}]*display:\s*none/);
    expect(mobileBlock).toMatch(/\.landing-signin\s*\{[^}]*display:\s*inline-flex/);
    expect(css).toMatch(/\.landing-page\s*\{[^}]*overflow-x:\s*clip/);
    expect(css).not.toMatch(/\.landing-page\s*\{[^}]*overflow:\s*hidden/);
  });

  it("renders the hero cleanly when RibbonGlow fails to load", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    ribbonState.shouldThrow = true;

    render(
      <MemoryRouter>
        <Landing authenticated={false} />
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: "WorkFlowHQ" })).toBeInTheDocument();
    expect(screen.queryByTestId("ribbon-glow")).not.toBeInTheDocument();
    errorSpy.mockRestore();
  });

  it("skips FlowLines animation under prefers-reduced-motion and cleans up rAF on unmount", () => {
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(42);
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    const mockMatchMedia = (matches: boolean) =>
      vi.fn().mockImplementation((query: string) => ({
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn()
      }));

    vi.stubGlobal("matchMedia", mockMatchMedia(true));
    const reduced = render(<FlowLines theme="dark" />);
    expect(rafSpy).not.toHaveBeenCalled();
    reduced.unmount();

    vi.stubGlobal("matchMedia", mockMatchMedia(false));
    const active = render(<FlowLines theme="light" />);
    expect(rafSpy).toHaveBeenCalledTimes(1);
    active.unmount();
    expect(cancelSpy).toHaveBeenCalledWith(42);
  });
});
