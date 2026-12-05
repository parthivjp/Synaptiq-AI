import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "./AuthProvider.jsx";

export default function AuthPage({ mode }) {
  const { session, loading, login, signup, error: sessionError } = useAuth();
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const isSignup = mode === "signup";

  if (!loading && session) return <Navigate to="/chat" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setSubmitting(true);
    const formData = new FormData(event.currentTarget);
    try {
      const action = isSignup ? signup : login;
      await action({
        email: formData.get("email"),
        password: formData.get("password"),
      });
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-5 py-12 text-slate-100">
      <section className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-8 shadow-2xl shadow-cyan-950/20 sm:p-10">
        <Link to="/" className="text-sm font-semibold text-cyan-300" aria-label="Synaptiq AI home">
          Synaptiq AI
        </Link>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight">
          {isSignup ? "Create your account" : "Welcome back"}
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          {isSignup ? "Start a more thoughtful conversation." : "Sign in to continue your conversations."}
        </p>
        <form className="mt-8 space-y-5" onChange={() => setFormError("")} onSubmit={handleSubmit}>
          <label className="block text-sm font-medium text-slate-300" htmlFor="email">
            Email address
            <input
              autoComplete="email"
              className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
              id="email"
              name="email"
              required
              type="email"
            />
          </label>
          <label className="block text-sm font-medium text-slate-300" htmlFor="password">
            Password
            <input
              autoComplete={isSignup ? "new-password" : "current-password"}
              className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
              id="password"
              minLength={8}
              name="password"
              required
              type="password"
            />
          </label>
          {(formError || sessionError) && (
            <p
              className="rounded-xl border border-rose-900 bg-rose-950/50 px-4 py-3 text-sm text-rose-200"
              role="alert"
            >
              {formError || sessionError}
            </p>
          )}
          <button
            className="w-full rounded-xl bg-cyan-300 px-4 py-3 font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={submitting || loading}
            type="submit"
          >
            {submitting ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-400">
          {isSignup ? "Already have an account?" : "New to Synaptiq?"}{" "}
          <Link
            className="font-medium text-cyan-300 hover:text-cyan-200"
            to={isSignup ? "/login" : "/signup"}
          >
            {isSignup ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </section>
    </main>
  );
}
