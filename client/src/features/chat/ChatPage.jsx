import { useCallback, useEffect, useMemo, useState } from "react";
import { LogOut, MessageSquarePlus, Pencil, Search, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider.jsx";
import { chatRequest } from "./api.js";

export default function ChatPage() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const activeConversation = conversations.find((item) => item.id === activeId);
  const visibleConversations = useMemo(
    () => conversations.filter((item) => item.title.toLowerCase().includes(search.toLowerCase())),
    [conversations, search],
  );
  const loadConversations = useCallback(async () => {
    const result = await chatRequest("/conversations", session.accessToken);
    setConversations(result.items);
  }, [session.accessToken]);

  useEffect(() => {
    let active = true;
    chatRequest("/conversations", session.accessToken)
      .then((result) => {
        if (active) setConversations(result.items);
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
    if (!activeId) {
      setMessages([]);
      return undefined;
    }
    let active = true;
    chatRequest(`/conversations/${activeId}/messages`, session.accessToken)
      .then((result) => {
        if (active) setMessages(result.items);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      });
    return () => {
      active = false;
    };
  }, [activeId, session.accessToken]);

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
    if (!content || !activeId || sending) return;
    const pendingId = `pending-${Date.now()}`;
    setDraft("");
    setSending(true);
    setMessages((current) => [...current, { id: pendingId, role: "user", content }]);
    try {
      const result = await chatRequest(`/conversations/${activeId}/messages`, session.accessToken, {
        method: "POST",
        body: JSON.stringify({ content }),
      });
      setMessages((current) => current.map((item) => (item.id === pendingId ? result.message : item)));
      setConversations((current) =>
        [result.conversation, ...current.filter((item) => item.id !== result.conversation.id)].sort(
          (left, right) => new Date(right.updatedAt) - new Date(left.updatedAt),
        ),
      );
    } catch (requestError) {
      setMessages((current) => current.filter((item) => item.id !== pendingId));
      setDraft(content);
      setError(requestError.message);
    } finally {
      setSending(false);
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
      setConversations((current) => current.map((item) => (item.id === conversation.id ? result.conversation : item)));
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
    <main className="flex h-screen min-h-[480px] bg-slate-950 text-slate-100">
      <aside className="flex w-72 shrink-0 flex-col border-r border-slate-800 bg-slate-900/70">
        <div className="flex items-center justify-between p-4">
          <span className="font-semibold tracking-wide text-cyan-200">Synaptiq AI</span>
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
          <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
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
        <div className="flex items-center justify-between border-t border-slate-800 p-4">
          <span className="truncate text-xs text-slate-400">{session.user.email}</span>
          <button
            aria-label="Sign out"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            onClick={signOut}
            type="button"
          >
            <LogOut aria-hidden="true" size={16} />
          </button>
        </div>
      </aside>
      <section aria-label="Chat" className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-slate-800 px-6 py-4">
          <h1 className="text-sm font-medium text-slate-200">{activeConversation?.title ?? "New conversation"}</h1>
        </header>
        {error && (
          <p className="mx-auto mt-4 max-w-3xl rounded-lg border border-rose-900 bg-rose-950/50 px-4 py-2 text-sm text-rose-200" role="alert">
            {error}
          </p>
        )}
        <div aria-live="polite" className="flex-1 overflow-y-auto px-4 py-8">
          {messages.length === 0 && (
            <div className="mx-auto mt-20 max-w-lg text-center">
              <h2 className="text-2xl font-semibold">What’s on your mind?</h2>
              <p className="mt-2 text-sm text-slate-400">
                {activeId ? "Write a message to add it to this conversation." : "Create a conversation to get started."}
              </p>
            </div>
          )}
          <ol className="mx-auto max-w-3xl space-y-5">
            {messages.map((message) => (
              <li className="rounded-2xl bg-slate-900 px-5 py-4" key={message.id}>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-cyan-300">
                  {message.role === "user" ? "You" : "Synaptiq"}
                </p>
                <p className="whitespace-pre-wrap text-sm leading-7 text-slate-200">{message.content}</p>
              </li>
            ))}
          </ol>
        </div>
        <form className="mx-auto mb-6 flex w-full max-w-3xl gap-3 px-4" onSubmit={sendMessage}>
          <label className="sr-only" htmlFor="message">
            Write a message
          </label>
          <textarea
            className="max-h-40 min-h-12 flex-1 resize-y rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm outline-none focus:border-cyan-700"
            disabled={!activeId || sending}
            id="message"
            maxLength={12000}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={activeId ? "Write a message…" : "Create a conversation first"}
            rows={1}
            value={draft}
          />
          <button
            className="self-end rounded-xl bg-cyan-300 px-5 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40"
            disabled={!activeId || !draft.trim() || sending}
            type="submit"
          >
            {sending ? "Saving…" : "Send"}
          </button>
        </form>
      </section>
    </main>
  );
}
