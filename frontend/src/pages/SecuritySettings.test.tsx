import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { authApi } from "../api/auth";
import SecuritySettings from "./SecuritySettings";

vi.mock("../api/auth", () => ({
  authApi: {
    getSessions: vi.fn(),
    getMfaStatus: vi.fn(),
    revokeSession: vi.fn(),
    revokeAllSessions: vi.fn(),
    startMfaSetup: vi.fn(),
    enableMfa: vi.fn(),
    disableMfa: vi.fn()
  }
}));

vi.mock("qrcode", () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,test-qr")
  }
}));

describe("SecuritySettings", () => {
  it("loads active sessions and revokes another device", async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.getMfaStatus).mockResolvedValue({
      enabled: false,
      enabledAt: null,
      recoveryCodesRemaining: 0
    });
    vi.mocked(authApi.getSessions).mockResolvedValue([
      {
        id: 1,
        current: true,
        userAgent: "Current",
        ipAddress: "127.0.0.1",
        createdAt: "2026-01-01",
        lastUsedAt: "2026-01-02",
        expiresAt: "2026-02-01"
      },
      {
        id: 2,
        current: false,
        userAgent: "Firefox",
        ipAddress: "10.0.0.2",
        createdAt: "2026-01-01",
        lastUsedAt: "2026-01-02",
        expiresAt: "2026-02-01"
      }
    ]);
    vi.mocked(authApi.revokeSession).mockResolvedValue();

    render(
      <MemoryRouter>
        <SecuritySettings onSignedOut={vi.fn()} />
      </MemoryRouter>
    );
    expect(await screen.findByText("Firefox")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: /revoke session/i })[0]);
    expect(authApi.revokeSession).toHaveBeenCalledWith(2);
  });

  it("starts authenticator setup after password confirmation", async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.getMfaStatus).mockResolvedValue({
      enabled: false,
      enabledAt: null,
      recoveryCodesRemaining: 0
    });
    vi.mocked(authApi.getSessions).mockResolvedValue([]);
    vi.mocked(authApi.startMfaSetup).mockResolvedValue({
      secret: "ABCDEF",
      otpAuthUri: "otpauth://totp/example"
    });

    render(
      <MemoryRouter>
        <SecuritySettings onSignedOut={vi.fn()} />
      </MemoryRouter>
    );
    await user.type(await screen.findByLabelText(/confirm your password/i), "password123");
    await user.click(screen.getByRole("button", { name: /set up mfa/i }));
    expect(await screen.findByText("ABCDEF")).toBeInTheDocument();
    expect(
      await screen.findByRole("img", { name: /qr code for adding workflowhq/i })
    ).toHaveAttribute("src", "data:image/png;base64,test-qr");
  });

  it("skips live security API calls in demo mode", () => {
    vi.clearAllMocks();
    render(
      <MemoryRouter initialEntries={["/settings/security"]}>
        <Routes>
          <Route
            element={
              <Outlet
                context={{
                  isDemo: true,
                  user: { id: 1, name: "Demo", email: "demo@example.com", role: "user", createdAt: "" }
                }}
              />
            }
          >
            <Route path="/settings/security" element={<SecuritySettings onSignedOut={vi.fn()} />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText(/available when signed into a live account/i)).toBeInTheDocument();
    expect(authApi.getSessions).not.toHaveBeenCalled();
    expect(authApi.getMfaStatus).not.toHaveBeenCalled();
  });
});
