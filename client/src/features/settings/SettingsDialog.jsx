import { useEffect, useRef, useState } from "react";
import { useToast } from "../../components/ui/ToastProvider.jsx";
import { chatRequest } from "../chat/api.js";

export default function SettingsDialog({ accessToken, preferences, onClose, onSaved }) {
  const [theme, setTheme] = useState(preferences.theme ?? "system");
  const [chatbotName, setChatbotName] = useState(preferences.chatbotName ?? "Synaptiq AI");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const nameInput = useRef(null);
  const { notify } = useToast();

  useEffect(() => {
    nameInput.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await chatRequest("/users/me/preferences", accessToken, {
        method: "PATCH",
        body: JSON.stringify({ theme, chatbotName }),
      });
      onSaved(result.user.preferences);
      notify("Your preferences have been saved.", "success");
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
      <section
        aria-labelledby="settings-title"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl"
        role="dialog"
      >
        <h2 className="text-xl font-semibold" id="settings-title">
          Personalization
        </h2>
        <p className="mt-1 text-sm text-slate-400">Choose how Synaptiq looks and responds to you.</p>
        <form className="mt-6 space-y-5" onSubmit={save}>
          <label className="block text-sm font-medium" htmlFor="chatbot-name">
            Chatbot name
            <input
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 outline-none focus:border-cyan-500"
              id="chatbot-name"
              maxLength={40}
              minLength={1}
              onChange={(event) => setChatbotName(event.target.value)}
              ref={nameInput}
              required
              value={chatbotName}
            />
          </label>
          <label className="block text-sm font-medium" htmlFor="theme">
            Theme
            <select
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 outline-none focus:border-cyan-500"
              id="theme"
              onChange={(event) => setTheme(event.target.value)}
              value={theme}
            >
              <option value="system">Use system setting</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          {error && (
            <p
              className="rounded-lg border border-rose-900 bg-rose-950/50 px-3 py-2 text-sm text-rose-100"
              role="alert"
            >
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              className="rounded-lg px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-lg bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
              disabled={saving}
              type="submit"
            >
              {saving ? "Saving…" : "Save preferences"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
