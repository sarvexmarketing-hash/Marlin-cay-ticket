"use client";

import { FormEvent, useState } from "react";
import { AlertCircle, Lock, Mail } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#090B10] px-4">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#10141D] p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/20 bg-white">
            <img
              src="/admin/images/marlin-cay-logo.png"
              alt="Marlin Cay Logo"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Marlin Cay Admin</h1>
            <p className="text-xs uppercase tracking-[0.2em] text-brand-500">
              Operations Console
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-400">
          Sign in with your authorized organizer, booking desk, or event manager
          credentials.
        </p>

        {error && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Work Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@marlincay.example.com"
                required
                className="w-full rounded-xl border border-white/10 bg-[#090B10] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-600 focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                required
                className="w-full rounded-xl border border-white/10 bg-[#090B10] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-600 focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-brand-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-brand-500/90 disabled:opacity-60"
          >
            {submitting ? "Authenticating..." : "Sign In to Console"}
          </button>
        </form>
      </div>
    </div>
  );
}
