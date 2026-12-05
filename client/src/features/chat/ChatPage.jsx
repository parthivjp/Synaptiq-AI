import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  LogOut,
  Menu,
  MessageSquarePlus,
  Pencil,
  RefreshCcw,
  Search,
  Settings,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider.jsx";
import { chatRequest } from "./api.js";
import MarkdownMessage from "./MarkdownMessage.jsx";
import SettingsDialog from "../settings/SettingsDialog.jsx";
import { useToast } from "../../components/ui/ToastProvider.jsx";

export default function ChatPage() {
  const { session, logout, updatePreferences } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [socketConnected, setSocketConnected] = useState(false);
  const [activeRequestId, setActiveRequestId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const formRef = useRef(null);
  const activeConversationIdRef = useRef(activeId);
  activeConversationIdRef.current = activeId;
  const activeRequestIdRef = useRef(activeRequestId);
  activeRequestIdRef.current = activeRequestId;

  const activeConversation = conversations.find((item) => item.id === activeId);
  const visibleConversations = useMemo(
    () => conversations.filter((item) => item.title.toLowerCase().includes(search.toLowerCase())),
    [conversations, search],
  );
  useEffect(() => {
    let active = true;
    chatRequest("/conversations", session.accessToken)
      .then(async (result) => {
        if (!active) return;
        if (result.items.length > 0) {
          setConversations(result.items);
          setActiveId(result.items[0].id);
          return;
        }

        const created = await chatRequest("/conversations", session.accessToken, {
          method: "POST",
          body: JSON.stringify({}),
        });
        if (active) {
          setConversations([created.conversation]);
          setActiveId(created.conversation.id);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session.accessToken]);

  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL ?? "http://localhost:4000", {
      auth: { token: session.accessToken },
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    const onConnect = () => {
      setSocketConnected(true);
      setError("");
    };
    const onDisconnect = () => setSocketConnected(false);
    const onConnectionError = () => {
      setSocketConnected(false);
      setError("Real-time connection failed. Check your connection and try again.");
    };
    const onUserMessage = ({ conversationId, requestId, message, conversation }) => {
      setConversations((current) =>
        [conversation, ...current.filter((item) => item.id !== conversation.id)].sort(
          (left, right) => new Date(right.updatedAt) - new Date(left.updatedAt),
        ),
      );
      if (conversationId !== activeConversationIdRef.current) return;
      setMessages((current) => {
        const pending = current.find((item) => item.id === `user-${requestId}`);
        if (pending) return current.map((item) => (item.id === pending.id ? message : item));
        if (current.some((item) => item.id === message.id)) return current;
        return [...current, message];
      });
    };
    const onToken = ({ conversationId, requestId, messageId, token }) => {
      if (conversationId !== activeConversationIdRef.current) return;
      setMessages((current) => {
        const placeholderId = `assistant-${requestId}`;
        if (current.some((item) => item.id === placeholderId)) {
          return current.map((item) =>
            item.id === placeholderId
              ? { ...item, id: messageId, content: `${item.content}${token}`, streaming: true }
              : item,
          );
        }
        const streamed = current.find((item) => item.id === messageId);
        if (streamed) {
          return current.map((item) =>
            item.id === messageId ? { ...item, content: `${item.content}${token}` } : item,
          );
        }
        return [...current, { id: messageId, role: "assistant", content: token, streaming: true }];
      });
    };
    const onDone = ({ conversationId, requestId, message, replacedMessageId }) => {
      if (conversationId === activeConversationIdRef.current) {
        setMessages((current) => {
          const withoutReplaced = current.filter((item) => item.id !== replacedMessageId);
          const placeholderId = `assistant-${requestId}`;
          if (withoutReplaced.some((item) => item.id === message.id)) {
            return withoutReplaced.map((item) => (item.id === message.id ? message : item));
          }
          if (withoutReplaced.some((item) => item.id === placeholderId)) {
            return withoutReplaced.map((item) => (item.id === placeholderId ? message : item));
          }
          return [...withoutReplaced, message];
        });
      }
      if (activeRequestIdRef.current === requestId) setActiveRequestId(null);
    };
    const onStopped = ({ conversationId, requestId }) => {
      if (conversationId === activeConversationIdRef.current) {
        setMessages((current) =>
          current.filter((item) => item.id !== `assistant-${requestId}` && !item.streaming),
        );
      }
      if (activeRequestIdRef.current === requestId) setActiveRequestId(null);
    };
    const onChatError = ({ conversationId, requestId, message }) => {
      setError(message);
      if (conversationId === activeConversationIdRef.current) {
        setMessages((current) =>
          current.filter((item) => item.id !== `assistant-${requestId}` && !item.streaming),
        );
      }
      if (activeRequestIdRef.current === requestId) setActiveRequestId(null);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectionError);
    socket.on("chat:user-message", onUserMessage);
    socket.on("chat:token", onToken);
    socket.on("chat:done", onDone);
    socket.on("chat:stopped", onStopped);
    socket.on("chat:error", onChatError);
    if (socket.connected) onConnect();

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [session.accessToken]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      setMessagesLoading(false);
      return undefined;
    }
    let active = true;
    setMessages([]);
    setMessagesLoading(true);
    chatRequest(`/conversations/${activeId}/messages`, session.accessToken)
      .then((result) => {
        if (active) setMessages(result.items);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setMessagesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeId, session.accessToken]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!activeId || !socketConnected || !socketRef.current) return;
    socketRef.current.emit("chat:join", { conversationId: activeId }, (result) => {
      if (!result?.ok) setError(result?.error ?? "Could not join this conversation.");
    });
  }, [activeId, socketConnected]);

  async function createConversation() {
    setError("");
    try {
      const result = await chatRequest("/conversations", session.accessToken, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setConversations((current) => [result.conversation, ...current]);
      setActiveId(result.conversation.id);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !activeId || activeRequestId || !socketConnected || !socketRef.current) return;
    const requestId = crypto.randomUUID();
    setDraft("");
    setError("");
    setActiveRequestId(requestId);
    setMessages((current) => [
      ...current,
      { id: `user-${requestId}`, role: "user", content },
      { id: `assistant-${requestId}`, role: "assistant", content: "", streaming: true },
    ]);
    socketRef.current.emit(
      "chat:send",
      { conversationId: activeId, requestId, content, category: activeConversation?.category },
      (result) => {
        if (!result?.ok) {
          setMessages((current) =>
            current.filter((item) => item.id !== `user-${requestId}` && item.id !== `assistant-${requestId}`),
          );
          setDraft(content);
          setActiveRequestId(null);
          setError(result?.error ?? "The message could not be sent.");
          return;
        }
        setMessages((current) =>
          current.map((item) =>
            item.id === `user-${requestId}`
              ? {
                  ...item,
                  id: result.messageId,
                  createdAt: new Date().toISOString(),
                }
              : item,
          ),
        );
      },
    );
  }

  function stopGeneration() {
    if (!activeRequestId || !socketRef.current) return;
    socketRef.current.emit("chat:stop", { requestId: activeRequestId }, (result) => {
      if (!result?.ok) setError(result?.error ?? "Could not stop the response.");
    });
  }

  function regenerateResponse(message) {
    if (!activeId || activeRequestId || !socketRef.current || !socketConnected) return;
    const requestId = crypto.randomUUID();
    setError("");
    setActiveRequestId(requestId);
    socketRef.current.emit(
      "chat:regenerate",
      { conversationId: activeId, assistantMessageId: message.id, requestId },
      (result) => {
        if (!result?.ok) {
          setActiveRequestId(null);
          setError(result?.error ?? "The response could not be regenerated.");
        }
      },
    );
  }

  async function updateCategory(category) {
    if (!activeId || category === activeConversation?.category) return;
    try {
      const result = await chatRequest(`/conversations/${activeId}`, session.accessToken, {
        method: "PATCH",
        body: JSON.stringify({ category }),
      });
      setConversations((current) =>
        current.map((item) => (item.id === activeId ? result.conversation : item)),
      );
      notify(`Chat category changed to ${category}.`, "success");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function rateResponse(message, rating) {
    try {
      await chatRequest("/feedback", session.accessToken, {
        method: "POST",
        body: JSON.stringify({
          conversationId: activeId,
          messageId: message.id,
          rating,
        }),
      });
      setMessages((current) =>
        current.map((item) => (item.id === message.id ? { ...item, feedback: rating } : item)),
      );
      notify("Thanks for rating this response.", "success");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function renameConversation(conversation) {
    const title = window.prompt("Choose a conversation title", conversation.title)?.trim();
    if (!title || title === conversation.title) return;
    try {
      const result = await chatRequest(`/conversations/${conversation.id}`, session.accessToken, {
        method: "PATCH",
        body: JSON.stringify({ title }),
      });
      setConversations((current) =>
        current.map((item) => (item.id === conversation.id ? result.conversation : item)),
      );
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function deleteConversation(conversation) {
    if (!window.confirm(`Delete “${conversation.title}”?`)) return;
    try {
      await chatRequest(`/conversations/${conversation.id}`, session.accessToken, { method: "DELETE" });
      setConversations((current) => current.filter((item) => item.id !== conversation.id));
      if (activeId === conversation.id) setActiveId(null);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function signOut() {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <main className="flex h-[100dvh] min-h-[480px] bg-slate-950 text-slate-100">
      {sidebarOpen && (
        <button
          aria-label="Close conversation menu"
          className="fixed inset-0 z-20 bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
          type="button"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-900 transition-transform sm:w-72 md:static md:z-auto md:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between p-4">
          <span className="font-semibold tracking-wide text-cyan-200">
            {session.user.preferences?.chatbotName ?? "Synaptiq AI"}
          </span>
          <button
            aria-label="New conversation"
            className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
            onClick={createConversation}
            type="button"
          >
            <MessageSquarePlus aria-hidden="true" size={18} />
          </button>
        </div>
        <label className="relative mx-3 mb-3">
          <Search
            aria-hidden="true"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            size={16}
          />
          <input
            aria-label="Search conversations"
            className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pl-9 pr-3 text-sm outline-none focus:border-cyan-700"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search conversations"
            value={search}
          />
        </label>
        <nav aria-label="Conversations" className="flex-1 space-y-1 overflow-y-auto px-2">
          {loading && <p className="px-3 py-2 text-sm text-slate-500">Loading conversations…</p>}
          {!loading && visibleConversations.length === 0 && (
            <p className="px-3 py-2 text-sm text-slate-500">No conversations yet.</p>
          )}
          {visibleConversations.map((conversation) => (
            <div
              className={`group flex items-center rounded-lg ${activeId === conversation.id ? "bg-slate-800" : "hover:bg-slate-800/60"}`}
              key={conversation.id}
            >
              <button
                aria-current={activeId === conversation.id ? "page" : undefined}
                className="min-w-0 flex-1 truncate px-3 py-2.5 text-left text-sm"
                onClick={() => setActiveId(conversation.id)}
                type="button"
              >
                {conversation.title}
              </button>
              <button
                aria-label={`Rename ${conversation.title}`}
                className="rounded p-1 text-slate-500 opacity-0 hover:text-white group-hover:opacity-100 focus:opacity-100"
                onClick={() => renameConversation(conversation)}
                type="button"
              >
                <Pencil aria-hidden="true" size={14} />
              </button>
              <button
                aria-label={`Delete ${conversation.title}`}
                className="mr-2 rounded p-1 text-slate-500 opacity-0 hover:text-rose-300 group-hover:opacity-100 focus:opacity-100"
                onClick={() => deleteConversation(conversation)}
                type="button"
              >
                <Trash2 aria-hidden="true" size={14} />
              </button>
            </div>
          ))}
        </nav>
        <div className="border-t border-slate-800 p-3">
          <p className="truncate px-2 py-1 text-xs text-slate-400">{session.user.email}</p>
          <div className="mt-1 flex justify-between">
            {session.user.role === "admin" && (
              <button
                aria-label="Admin analytics"
                className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
                onClick={() => navigate("/admin")}
                type="button"
              >
                Analytics
              </button>
            )}
            <button
              aria-label="Personalization"
              className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
              onClick={() => setSettingsOpen(true)}
              type="button"
            >
              <Settings aria-hidden="true" size={15} />
              Settings
            </button>
            <button
              aria-label="Sign out"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
              onClick={signOut}
              type="button"
            >
              <LogOut aria-hidden="true" size={16} />
            </button>
          </div>
        </div>
      </aside>
      <section aria-label="Chat" className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-800 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              aria-label={sidebarOpen ? "Close conversation menu" : "Open conversation menu"}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white md:hidden"
              onClick={() => setSidebarOpen((open) => !open)}
              type="button"
            >
              {sidebarOpen ? <X aria-hidden="true" size={18} /> : <Menu aria-hidden="true" size={18} />}
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-medium text-slate-200">
                {activeConversation?.title ?? "New conversation"}
              </h1>
              <p className="text-xs text-slate-500">
                {session.user.preferences?.chatbotName ?? "Synaptiq AI"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <label>
              <span className="sr-only">Chat category</span>
              <select
                aria-label="Chat category"
                className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-300 disabled:opacity-50"
                disabled={!activeId}
                onChange={(event) => updateCategory(event.target.value)}
                value={activeConversation?.category ?? "casual"}
              >
                <option value="casual">Casual</option>
                <option value="professional">Professional</option>
                <option value="creative">Creative</option>
              </select>
            </label>
            <p aria-live="polite" className="hidden text-xs text-slate-500 sm:block">
              {socketConnected ? "Connected" : "Reconnecting…"}
            </p>
          </div>
        </header>
        {error && (
          <p
            className="mx-auto mt-4 max-w-3xl rounded-lg border border-rose-900 bg-rose-950/50 px-4 py-2 text-sm text-rose-200"
            role="alert"
          >
            {error}
          </p>
        )}
        <div className="flex-1 overflow-y-auto px-4 py-8">
          {messagesLoading && (
            <div aria-label="Loading messages" className="mx-auto max-w-3xl space-y-4">
              <div className="h-20 animate-pulse rounded-2xl bg-slate-900" />
              <div className="ml-auto h-16 w-3/4 animate-pulse rounded-2xl bg-slate-900" />
            </div>
          )}
          {!messagesLoading && messages.length === 0 && (
            <div className="mx-auto mt-20 max-w-lg text-center">
              <h2 className="text-2xl font-semibold">What’s on your mind?</h2>
              <p className="mt-2 text-sm text-slate-400">
                {activeId
                  ? "Write a message to add it to this conversation."
                  : "Create a conversation to get started."}
              </p>
            </div>
          )}
          <ol
            aria-live="polite"
            aria-relevant="additions text"
            className="mx-auto max-w-3xl space-y-5"
            role="log"
          >
            {messages.map((message) => (
              <li className="rounded-2xl bg-slate-900 px-5 py-4" key={message.id}>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-cyan-300">
                  {message.role === "user" ? "You" : "Synaptiq"}
                </p>
                <div>
                  {message.role === "assistant" ? (
                    <MarkdownMessage content={message.content} />
                  ) : (
                    <p className="whitespace-pre-wrap text-sm leading-7 text-slate-200">{message.content}</p>
                  )}
                  {message.streaming && (
                    <span aria-label="Assistant is typing" className="ml-1 animate-pulse">
                      ▍
                    </span>
                  )}
                </div>
                {message.role === "assistant" && !message.streaming && (
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      aria-label="Rate response up"
                      aria-pressed={message.feedback === "up"}
                      className={`rounded-lg p-1.5 hover:bg-slate-800 ${
                        message.feedback === "up" ? "text-emerald-300" : "text-slate-500"
                      }`}
                      onClick={() => rateResponse(message, "up")}
                      type="button"
                    >
                      <ThumbsUp aria-hidden="true" size={15} />
                    </button>
                    <button
                      aria-label="Rate response down"
                      aria-pressed={message.feedback === "down"}
                      className={`rounded-lg p-1.5 hover:bg-slate-800 ${
                        message.feedback === "down" ? "text-rose-300" : "text-slate-500"
                      }`}
                      onClick={() => rateResponse(message, "down")}
                      type="button"
                    >
                      <ThumbsDown aria-hidden="true" size={15} />
                    </button>
                  </div>
                )}
                {message.role === "assistant" &&
                  !message.streaming &&
                  message.id === [...messages].reverse().find((item) => item.role === "assistant")?.id && (
                    <button
                      aria-label="Regenerate response"
                      className="mt-3 inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
                      disabled={Boolean(activeRequestId)}
                      onClick={() => regenerateResponse(message)}
                      type="button"
                    >
                      <RefreshCcw aria-hidden="true" size={13} />
                      Regenerate
                    </button>
                  )}
              </li>
            ))}
            <li aria-hidden="true" ref={messagesEndRef} />
          </ol>
        </div>
        <form className="mx-auto mb-6 flex w-full max-w-3xl gap-3 px-4" onSubmit={sendMessage} ref={formRef}>
          <label className="sr-only" htmlFor="message">
            Write a message
          </label>
          <textarea
            className="max-h-40 min-h-12 flex-1 resize-y rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm outline-none focus:border-cyan-700"
            disabled={!activeId || Boolean(activeRequestId) || !socketConnected}
            id="message"
            maxLength={12000}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                formRef.current?.requestSubmit();
              }
            }}
            placeholder={activeId ? "Write a message…" : "Create a conversation first"}
            rows={1}
            value={draft}
          />
          {activeRequestId ? (
            <button
              aria-label="Stop generating"
              className="self-end rounded-xl border border-slate-700 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800"
              onClick={stopGeneration}
              type="button"
            >
              <Square aria-hidden="true" className="mr-2 inline" size={14} />
              Stop
            </button>
          ) : (
            <button
              className="self-end rounded-xl bg-cyan-300 px-5 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40"
              disabled={!activeId || !draft.trim() || !socketConnected}
              type="submit"
            >
              Send
            </button>
          )}
        </form>
      </section>
      {settingsOpen && (
        <SettingsDialog
          accessToken={session.accessToken}
          onClose={() => setSettingsOpen(false)}
          onSaved={updatePreferences}
          preferences={session.user.preferences ?? { theme: "system", chatbotName: "Synaptiq AI" }}
        />
      )}
    </main>
  );
}
