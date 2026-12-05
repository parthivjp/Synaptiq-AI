import { Link, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "../features/auth/AuthProvider.jsx";
import AuthPage from "../features/auth/AuthPage.jsx";

function LandingPage() {
  const { session } = useAuth();
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <section className="mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center px-6 text-center">
        <p className="mb-4 text-sm font-medium uppercase tracking-[0.3em] text-cyan-300">Synaptiq AI</p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">A clearer way to think.</h1>
        <p className="mt-5 max-w-xl text-lg text-slate-400">
          Your conversations, ideas, and questions — all in one thoughtful space.
        </p>
        <Link
          className="mt-8 rounded-xl bg-cyan-300 px-6 py-3 font-semibold text-slate-950 transition hover:bg-cyan-200"
          to={session ? "/chat" : "/signup"}
        >
          Start a conversation
        </Link>
        {!session && (
          <Link className="mt-4 text-sm text-slate-400 hover:text-white" to="/login">
            Already have an account? Sign in
          </Link>
        )}
      </section>
    </main>
  );
}

function ProtectedChat() {
  const { session, loading } = useAuth();
  if (loading) return <main className="min-h-screen bg-slate-950" aria-label="Loading session" />;
  if (!session) return <Navigate to="/login" replace />;
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 text-slate-100">
      <section className="text-center">
        <p className="text-sm text-cyan-300">Signed in as {session.user.email}</p>
        <h1 className="mt-3 text-3xl font-semibold">Your conversations are ready.</h1>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<LandingPage />} path="/" />
        <Route element={<AuthPage mode="login" />} path="/login" />
        <Route element={<AuthPage mode="signup" />} path="/signup" />
        <Route element={<ProtectedChat />} path="/chat" />
      </Routes>
    </AuthProvider>
  );
}
