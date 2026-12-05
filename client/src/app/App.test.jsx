import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "./App.jsx";

vi.mock("socket.io-client", () => ({
  io: () => ({
    connected: false,
    on: () => {},
    disconnect: () => {},
  }),
}));

describe("App", () => {
  it("renders the chatbot landing view", () => {
    render(
      <BrowserRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
        <App />
      </BrowserRouter>,
    );
    expect(screen.getByRole("heading", { name: "A clearer way to think." })).toBeInTheDocument();
  });

  it("creates an account and protects the conversation route", async () => {
    const user = userEvent.setup();
    window.history.pushState({}, "", "/signup");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ error: { code: "INVALID_REFRESH_TOKEN", message: "Unauthorized" } }),
            {
              status: 401,
              headers: { "Content-Type": "application/json" },
            },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              accessToken: "test-access-token",
              user: { id: "user-1", email: "hello@example.com", role: "user" },
            }),
            { status: 201, headers: { "Content-Type": "application/json" } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ items: [], nextCursor: null }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        ),
    );
    render(
      <BrowserRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
        <App />
      </BrowserRouter>,
    );

    await user.type(screen.getByLabelText("Email address"), "hello@example.com");
    await user.type(screen.getByLabelText("Password"), "example-pass-123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "New conversation" })).toBeInTheDocument();
    });
  });
});
