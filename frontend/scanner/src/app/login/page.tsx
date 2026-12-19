"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Lock, Mail } from "lucide-react";
import { API_URL, TokenResponse, saveScannerAuth } from "@/lib/api";

export default function ScannerLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message || "Invalid credentials");
      }
      const data = (await res.json()) as TokenResponse;
      const canScan =
        data.user.role_name === "super_admin" ||
        data.user.permissions.includes("scanner:scan");
      if (!canScan) {
        throw new Error("This account does not have QR scanner permissions.");
      }
      saveScannerAuth(data);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#050608] px-4">
      <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#0D1017] p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/20 bg-white">
            <img
              src="/scanner/images/marlin-cay-logo.png"
              alt="Marlin Cay Logo"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Gate Entry Scanner</h1>
            <p className="text-xs uppercase tracking-[0.18em] text-[#D4AF37]">
              Marlin Cay Staff
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-5 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Staff Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="gate@marlincay.example.com"
                className="w-full rounded-xl border border-white/15 bg-[#050608] py-3 pl-10 pr-4 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/15 bg-[#050608] py-3 pl-10 pr-4 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#D4AF37] py-3.5 text-sm font-bold text-black transition active:scale-[0.99] disabled:opacity-60"
          >
            {loading ? "Signing In..." : "Start Gate Shift"}
          </button>
        </form>
      </div>
    </div>
  );
}
