import { useEffect, useState } from "react";
import { ArrowLeft, BarChart3, Bot, MessageSquare, Users } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider.jsx";
import { chatRequest } from "../chat/api.js";

function Metric({ icon: Icon, label, value }) {
  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <div className="flex items-center gap-2 text-sm text-slate-400">
        <Icon aria-hidden="true" size={16} />
        {label}
      </div>
      <p className="mt-3 text-3xl font-semibold text-slate-100">{value}</p>
    </article>
  );
}

export default function AdminDashboard() {
  const { session } = useAuth();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    chatRequest(`/admin/analytics?days=${days}`, session.accessToken)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      });
    return () => {
      active = false;
    };
  }, [days, session.accessToken]);

  const ratings = data
    ? [
        { label: "Thumbs up", count: data.ratings.up },
        { label: "Thumbs down", count: data.ratings.down },
      ]
    : [];

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cyan-300/10 p-3 text-cyan-200">
              <BarChart3 aria-hidden="true" size={22} />
            </div>
            <div>
              <p className="text-sm text-cyan-200">Synaptiq AI</p>
              <h1 className="text-2xl font-semibold sm:text-3xl">Admin analytics</h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <label className="sr-only" htmlFor="analytics-period">
              Analytics period
            </label>
            <select
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
              id="analytics-period"
              onChange={(event) => setDays(Number(event.target.value))}
              value={days}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
            <Link
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-900"
              to="/chat"
            >
              <ArrowLeft aria-hidden="true" size={16} />
              Back to chat
            </Link>
          </div>
        </header>

        {error && (
          <p
            aria-live="polite"
            className="mt-6 rounded-xl border border-rose-900 bg-rose-950/50 p-4 text-rose-200"
          >
            {error}
          </p>
        )}
        {!data && !error && (
          <p aria-live="polite" className="mt-8 text-slate-400">
            Loading analytics…
          </p>
        )}
        {data && (
          <>
            <section aria-label="Summary metrics" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Metric icon={Users} label="Users" value={data.totals.users.toLocaleString()} />
              <Metric
                icon={MessageSquare}
                label="Conversations"
                value={data.totals.conversations.toLocaleString()}
              />
              <Metric icon={Bot} label="Messages" value={data.totals.messages.toLocaleString()} />
              <Metric
                icon={BarChart3}
                label="Average response"
                value={`${data.totals.averageResponseTimeMs.toLocaleString()} ms`}
              />
            </section>

            <section className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
              <article className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                <h2 className="font-medium">Daily activity</h2>
                <p className="mt-1 text-sm text-slate-400">Messages and active users</p>
                <div className="mt-4 h-72" role="img" aria-label="Daily messages and active users chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.daily} margin={{ top: 8, right: 12, left: -20, bottom: 4 }}>
                      <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                      <XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                      <Tooltip />
                      <Line dataKey="messageCount" name="Messages" stroke="#67e8f9" strokeWidth={2} />
                      <Line dataKey="activeUsers" name="Active users" stroke="#c4b5fd" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </article>
              <article className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                <h2 className="font-medium">Response ratings</h2>
                <p className="mt-1 text-sm text-slate-400">Last {data.periodDays} days</p>
                <div className="mt-4 h-72" role="img" aria-label="Response rating distribution chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={ratings} margin={{ top: 8, right: 12, left: -20, bottom: 4 }}>
                      <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                      <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#67e8f9" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>
            </section>

            <section aria-label="Token usage" className="mt-6 grid gap-4 sm:grid-cols-2">
              <Metric
                icon={BarChart3}
                label="Input tokens"
                value={data.totals.tokenUsage.input.toLocaleString()}
              />
              <Metric
                icon={BarChart3}
                label="Output tokens"
                value={data.totals.tokenUsage.output.toLocaleString()}
              />
            </section>
          </>
        )}
      </div>
    </main>
  );
}
