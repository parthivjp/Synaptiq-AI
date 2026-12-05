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
  it("renders the chatbot landing view", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: "INVALID_REFRESH_TOKEN", message: "Unauthorized" } }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <BrowserRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
        <App />
      </BrowserRouter>,
    );
    expect(screen.getByRole("heading", { name: "A clearer way to think." })).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 0));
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
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              conversation: {
                id: "0123456789abcdef01234567",
                title: "New conversation",
                category: "casual",
                updatedAt: new Date().toISOString(),
              },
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

  it("shows analytics to an admin session", async () => {
    window.history.pushState({}, "", "/admin");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              accessToken: "admin-access-token",
              user: { id: "admin-1", email: "admin@example.com", role: "admin" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              periodDays: 30,
              totals: {
                users: 1,
                conversations: 2,
                messages: 3,
                averageResponseTimeMs: 120,
                tokenUsage: { input: 20, output: 30 },
              },
              daily: [],
              ratings: { up: 1, down: 0 },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        ),
    );
    render(
      <BrowserRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
        <App />
      </BrowserRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: "Admin analytics" }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText("120 ms")).toBeInTheDocument();
  });
});
