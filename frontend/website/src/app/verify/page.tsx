"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  MapPin,
  Search,
  ShieldCheck,
  Tag,
  XCircle,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { OrnateCorners } from "@/components/Ornament";
import { PublicTicketVerification, verifyPublicTicket } from "@/lib/api";

export default function VerifyTicketPage() {
  const [ticketId, setTicketId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicTicketVerification | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const prefill = params.get("id") || params.get("ticket");
      if (prefill) {
        setTicketId(prefill);
        setLoading(true);
        verifyPublicTicket(prefill).then((res) => {
          setLoading(false);
          if (res.error) setError(res.error);
          else if (res.data) setResult(res.data);
        });
      }
    }
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    const res = await verifyPublicTicket(ticketId);
    setLoading(false);
    if (res.error) {
      setError(res.error);
    } else if (res.data) {
      setResult(res.data);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-obsidian">
      <Navbar />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-16 sm:px-6">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-silver-muted hover:text-gold-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Festival Portal
        </Link>

        <div className="relative rounded-3xl border border-gold/30 bg-charcoal p-8 shadow-2xl">
          <OrnateCorners />
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-gold/50 bg-gold/10 text-gold-light">
            <ShieldCheck className="h-6 w-6" />
          </div>

          <h1 className="mt-5 font-display text-3xl font-bold uppercase tracking-wider text-white">
            Verify Your Pass
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-silver-muted">
            Enter your unique Ticket ID (e.g.,{" "}
            <span className="font-mono text-gold-light">TKT-2026-XXXXXXXX</span>)
            to confirm pass authenticity. Verification does not mark your ticket
            as used and exposes zero private personal details.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={ticketId}
              onChange={(e) => setTicketId(e.target.value)}
              placeholder="Enter Ticket ID (e.g. TKT-2026-A1B2C3D4)"
              className="flex-1 rounded-full border border-gold/30 bg-obsidian px-5 py-3 font-mono text-sm uppercase text-white placeholder:font-sans placeholder:normal-case placeholder:text-silver-muted/60 focus:border-gold focus:outline-none"
              required
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-7 py-3 text-xs font-bold uppercase tracking-[0.18em] text-obsidian transition hover:brightness-105 disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              {loading ? "Checking..." : "Verify Pass"}
            </button>
          </form>

          {error && (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-200">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold">Verification Failed</p>
                <p className="mt-0.5 text-rose-200/80">{error}</p>
              </div>
            </div>
          )}

          {result && (
            <div
              className={`mt-6 rounded-2xl border p-6 ${
                result.valid
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : result.status === "used"
                  ? "border-amber-500/40 bg-amber-500/10"
                  : "border-rose-500/40 bg-rose-500/10"
              }`}
            >
              <div className="flex items-center gap-3">
                {result.valid ? (
                  <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                ) : result.status === "used" ? (
                  <AlertCircle className="h-7 w-7 text-amber-400" />
                ) : (
                  <XCircle className="h-7 w-7 text-rose-400" />
                )}
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-silver-muted">
                    Status: {result.status.toUpperCase()}
                  </span>
                  <h2 className="font-display text-lg font-bold text-white">
                    {result.valid
                      ? "Authentic Active Ticket"
                      : result.status === "used"
                      ? "Authentic Pass (Already Used)"
                      : "Invalid / Inactive Ticket"}
                  </h2>
                </div>
              </div>

              <p className="mt-3 text-sm text-silver">{result.message}</p>

              <div className="mt-5 grid gap-3 border-t border-white/10 pt-4 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs text-silver-muted">Ticket ID</span>
                  <p className="font-mono font-semibold text-white">
                    {result.ticket_code}
                  </p>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-xs text-silver-muted">
                    <Tag className="h-3 w-3 text-gold" /> Category
                  </span>
                  <p className="font-semibold text-white">
                    {result.ticket_category}
                  </p>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-xs text-silver-muted">
                    <Calendar className="h-3 w-3 text-gold" /> Event
                  </span>
                  <p className="font-semibold text-white">{result.event_name}</p>
                  <p className="text-xs text-silver-muted">{result.event_date}</p>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-xs text-silver-muted">
                    <MapPin className="h-3 w-3 text-gold" /> Venue
                  </span>
                  <p className="font-semibold text-white">{result.venue_name}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
