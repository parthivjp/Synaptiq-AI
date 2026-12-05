import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../components/ui/ToastProvider.jsx";
import ChatPage from "./ChatPage.jsx";

const socketState = vi.hoisted(() => ({
  connected: true,
  emissions: [],
  listeners: {},
}));

vi.mock("socket.io-client", () => ({
  io: () => ({
    get connected() {
      return socketState.connected;
    },
    on(event, callback) {
      socketState.listeners[event] = callback;
    },
    emit(event, payload, acknowledge) {
      socketState.emissions.push({ event, payload });
      if (event === "chat:join") acknowledge({ ok: true });
      if (event === "chat:send") acknowledge({ ok: true, messageId: "user-message-id" });
      if (event === "chat:regenerate") acknowledge({ ok: true });
      if (event === "chat:stop") acknowledge({ ok: true });
    },
    disconnect() {},
  }),
}));

vi.mock("../auth/AuthProvider.jsx", () => ({
  useAuth: () => ({
    session: {
      accessToken: "test-access-token",
      user: { email: "hello@example.com", role: "user" },
    },
    logout: vi.fn(),
  }),
}));

const conversation = {
  id: "0123456789abcdef01234567",
  title: "Existing conversation",
  category: "casual",
  updatedAt: new Date().toISOString(),
};

function response(data) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  socketState.connected = true;
  socketState.emissions = [];
  socketState.listeners = {};
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(response({ items: [conversation], nextCursor: null }))
      .mockResolvedValue(response({ items: [], nextCursor: null })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openConversation(user) {
  render(
    <MemoryRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
      <ToastProvider>
        <ChatPage />
      </ToastProvider>
    </MemoryRouter>,
  );
  await user.click(await screen.findByRole("button", { name: "Existing conversation" }));
  await screen.findByRole("heading", { name: "Existing conversation" });
}

describe("ChatPage streaming", () => {
  it("creates and selects a conversation for a new user and enables the composer", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ items: [], nextCursor: null }))
      .mockResolvedValueOnce(response({ conversation }))
      .mockResolvedValueOnce(response({ items: [], nextCursor: null }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <MemoryRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
        <ToastProvider>
          <ChatPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Existing conversation" })).toBeInTheDocument();
    expect(screen.getByLabelText("Write a message")).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("sends an optimistic message, renders streamed tokens, and stops generation", async () => {
    const user = userEvent.setup();
    await openConversation(user);
    await user.type(screen.getByLabelText("Write a message"), "hello there");
    await user.click(screen.getByRole("button", { name: "Send" }));

    const send = socketState.emissions.find(({ event }) => event === "chat:send");
    expect(send.payload.content).toBe("hello there");
    expect(screen.getByText("hello there")).toBeInTheDocument();

    act(() => {
      socketState.listeners["chat:token"]({
        conversationId: conversation.id,
        requestId: send.payload.requestId,
        messageId: "assistant-message-id",
        token: "Hello ",
      });
    });
    expect(screen.getByRole("log")).toHaveTextContent("Hello");
    expect(screen.getByLabelText("Assistant is typing")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Stop generating" }));
    expect(socketState.emissions.at(-1).event).toBe("chat:stop");
    act(() => {
      socketState.listeners["chat:stopped"]({
        conversationId: conversation.id,
        requestId: send.payload.requestId,
      });
    });
    expect(screen.queryByLabelText("Assistant is typing")).not.toBeInTheDocument();
  });

  it("replaces a prior answer after regenerating it", async () => {
    const user = userEvent.setup();
    await openConversation(user);
    await user.type(screen.getByLabelText("Write a message"), "explain the tides");
    await user.click(screen.getByRole("button", { name: "Send" }));

    const send = socketState.emissions.find(({ event }) => event === "chat:send");
    act(() => {
      socketState.listeners["chat:done"]({
        conversationId: conversation.id,
        requestId: send.payload.requestId,
        message: { id: "old-answer", role: "assistant", content: "The old answer." },
      });
    });
    await user.click(await screen.findByRole("button", { name: "Regenerate response" }));

    const regenerate = socketState.emissions.find(({ event }) => event === "chat:regenerate");
    expect(regenerate.payload.assistantMessageId).toBe("old-answer");
    act(() => {
      socketState.listeners["chat:token"]({
        conversationId: conversation.id,
        requestId: regenerate.payload.requestId,
        messageId: "new-answer",
        token: "A new answer.",
      });
    });
    act(() => {
      socketState.listeners["chat:done"]({
        conversationId: conversation.id,
        requestId: regenerate.payload.requestId,
        replacedMessageId: "old-answer",
        message: { id: "new-answer", role: "assistant", content: "A new answer." },
      });
    });

    expect(screen.queryByText("The old answer.")).not.toBeInTheDocument();
    expect(screen.getByText("A new answer.")).toBeInTheDocument();
  });
});
