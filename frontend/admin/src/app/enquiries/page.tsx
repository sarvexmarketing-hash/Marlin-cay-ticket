"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  MessageCircle,
  Phone,
  PhoneCall,
  RefreshCw,
  Search,
  TicketPlus,
  XCircle,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/api";

interface PassEnquiryItem {
  id: string;
  event_id?: string | null;
  event_name?: string | null;
  ticket_category_id?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  preferred_category?: string | null;
  requested_quantity: number;
  notes?: string | null;
  status: "new" | "contacted" | "converted" | "closed";
  handled_by_id?: string | null;
  handled_by_name?: string | null;
  staff_notes?: string | null;
  contacted_at?: string | null;
  created_at: string;
  updated_at: string;
}

interface PassEnquiryListResponse {
  items: PassEnquiryItem[];
  total: number;
  new_count: number;
  contacted_count: number;
  converted_count: number;
  closed_count: number;
}

function extractUtrFromNotes(notes?: string | null): string {
  if (!notes) return "";
  const m = notes.match(/UTR:\s*([A-Za-z0-9_-]+)/i);
  return m ? m[1] : "";
}

function toTelHref(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length === 10) return `tel:+91${digits}`;
  return `tel:+${digits}`;
}

function toWhatsAppHref(phone: string, item: PassEnquiryItem): string {
  let digits = phone.replace(/[^\d]/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  const passText = item.preferred_category || "passes";
  const msg = `Hello ${item.customer_name}, thank you for enquiring about ${item.requested_quantity} ${passText} for ${item.event_name || "Sound of Sands 3.0"} at Marlin Cay. How can we assist you with your reservation?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

const STATUS_BADGE: Record<string, string> = {
  new: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  contacted: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  converted: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  closed: "bg-slate-500/15 text-slate-400 border-slate-500/30",
};

export default function PassEnquiriesPage() {
  const { hasPermission } = useAuth();
  const [data, setData] = useState<PassEnquiryListResponse>({
    items: [],
    total: 0,
    new_count: 0,
    contacted_count: 0,
    converted_count: 0,
    closed_count: 0,
  });
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await apiFetch<PassEnquiryListResponse>(`/enquiries?${params.toString()}`);
      setData(res);
      setNoteDrafts((prev) => {
        const next = { ...prev };
        res.items.forEach((item) => {
          if (next[item.id] === undefined) {
            next[item.id] = item.staff_notes || "";
          }
        });
        return next;
      });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Failed to load enquiries",
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadEnquiries();
  }, [loadEnquiries]);

  const updateEnquiry = async (
    id: string,
    payload: { status?: string; staff_notes?: string }
  ) => {
    setSavingId(id);
    setFeedback(null);
    try {
      const updated = await apiFetch<PassEnquiryItem>(`/enquiries/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setData((prev) => {
        const nextItems = prev.items.map((x) => (x.id === id ? updated : x));
        const prevItem = prev.items.find((x) => x.id === id);
        let newCount = prev.new_count;
        let contactedCount = prev.contacted_count;
        let convertedCount = prev.converted_count;
        let closedCount = prev.closed_count;
        if (prevItem && prevItem.status !== updated.status) {
          if (prevItem.status === "new") newCount = Math.max(0, newCount - 1);
          if (prevItem.status === "contacted") contactedCount = Math.max(0, contactedCount - 1);
          if (prevItem.status === "converted") convertedCount = Math.max(0, convertedCount - 1);
          if (prevItem.status === "closed") closedCount = Math.max(0, closedCount - 1);

          if (updated.status === "new") newCount += 1;
          if (updated.status === "contacted") contactedCount += 1;
          if (updated.status === "converted") convertedCount += 1;
          if (updated.status === "closed") closedCount += 1;
        }
        return {
          ...prev,
          items: statusFilter ? nextItems.filter((x) => x.status === statusFilter) : nextItems,
          new_count: newCount,
          contacted_count: contactedCount,
          converted_count: convertedCount,
          closed_count: closedCount,
        };
      });
      setFeedback({ type: "ok", msg: "Enquiry updated." });
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Update failed",
      });
    } finally {
      setSavingId(null);
    }
  };

  const canWrite = hasPermission("bookings:write");

  return (
    <AdminShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-500">
              Concierge Callback &amp; UPI Payment Queue
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              Pass Enquiries &amp; QR Payments
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Visitors submitting enquiries or UPI QR payment details (UTR, Name, WhatsApp, Email). Click Create Booking to generate passes in 1 click.
            </p>
          </div>
          <button
            type="button"
            onClick={loadEnquiries}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-[#121620] dark:text-slate-200 dark:hover:bg-white/5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                : "border-rose-500/30 bg-rose-500/10 text-rose-500"
            }`}
          >
            {feedback.msg}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#0E1118]">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pending Callback
            </p>
            <p className="mt-2 text-3xl font-bold text-amber-500">{data.new_count}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#0E1118]">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Contacted
            </p>
            <p className="mt-2 text-3xl font-bold text-sky-400">{data.contacted_count}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#0E1118]">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Converted to Booking
            </p>
            <p className="mt-2 text-3xl font-bold text-emerald-400">{data.converted_count}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#0E1118]">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Enquiries
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">{data.total}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#0E1118]">
          <div className="flex flex-wrap gap-2">
            {[
              { value: "", label: "All" },
              { value: "new", label: `New (${data.new_count})` },
              { value: "contacted", label: `Contacted (${data.contacted_count})` },
              { value: "converted", label: `Converted (${data.converted_count})` },
              { value: "closed", label: `Closed (${data.closed_count})` },
            ].map((tab) => (
              <button
                key={tab.value || "all"}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  statusFilter === tab.value
                    ? "bg-brand-500 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email, UTR..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-brand-500 focus:outline-none dark:border-white/10 dark:bg-[#121620] dark:text-white"
            />
          </div>
        </div>

        {/* Enquiries List */}
        {loading && data.items.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 dark:border-white/10 dark:bg-[#0E1118] dark:text-slate-400">
            Loading pass enquiries...
          </div>
        ) : data.items.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center dark:border-white/10 dark:bg-[#0E1118]">
            <PhoneCall className="mx-auto h-9 w-9 text-slate-400" />
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
              No pass enquiries found
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Customer enquiries submitted from the public website will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {data.items.map((item) => {
              const utr = extractUtrFromNotes(item.notes);
              const bookingQuery = new URLSearchParams({
                new: "1",
                enquiryId: item.id,
                name: item.customer_name,
                phone: item.customer_phone,
                qty: String(item.requested_quantity || 1),
                ...(item.customer_email ? { email: item.customer_email } : {}),
                ...(utr ? { utr } : {}),
                ...(item.ticket_category_id ? { categoryId: item.ticket_category_id } : {}),
                ...(item.notes ? { notes: item.notes } : {}),
              }).toString();

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0E1118]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                          {item.customer_name}
                        </h2>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
                            STATUS_BADGE[item.status] || STATUS_BADGE.new
                          }`}
                        >
                          {item.status}
                        </span>
                        {utr && (
                          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-400">
                            UPI PAID • UTR: {utr}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">
                          {item.customer_phone}
                        </span>
                        {item.customer_email && (
                          <span className="text-xs font-medium text-sky-500 dark:text-sky-400">
                            {item.customer_email}
                          </span>
                        )}
                        <span>
                          Pass:{" "}
                          <strong className="text-slate-900 dark:text-white">
                            {item.preferred_category || "General Enquiry"}
                          </strong>{" "}
                          × {item.requested_quantity}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Clock className="h-3.5 w-3.5" />
                          {new Date(item.created_at).toLocaleString("en-IN")}
                        </span>
                      </div>

                      {item.notes && (
                        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-white/[0.04] dark:text-slate-300">
                          Customer note: {item.notes}
                        </p>
                      )}
                    </div>

                    {/* Call & Booking Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={toTelHref(item.customer_phone)}
                        onClick={() => {
                          if (canWrite && item.status === "new") {
                            void updateEnquiry(item.id, { status: "contacted" });
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Call {item.customer_phone}
                      </a>

                      <a
                        href={toWhatsAppHref(item.customer_phone, item)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-400 transition hover:bg-emerald-500/20"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>

                      {canWrite && (
                        <Link
                          href={`/bookings?${bookingQuery}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-brand-600"
                        >
                          <TicketPlus className="h-3.5 w-3.5" />
                          Create Booking
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Staff Callback Notes & Status Controls */}
                  {canWrite && (
                    <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-white/10">
                      <input
                        type="text"
                        value={noteDrafts[item.id] ?? ""}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Add callback notes (e.g. asked to call back at 6 PM)..."
                        className="min-w-[240px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-brand-500 focus:outline-none dark:border-white/10 dark:bg-[#121620] dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={savingId === item.id}
                        onClick={() =>
                          updateEnquiry(item.id, { staff_notes: noteDrafts[item.id] ?? "" })
                        }
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                      >
                        Save Note
                      </button>

                      {item.status === "new" && (
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() =>
                            updateEnquiry(item.id, {
                              status: "contacted",
                              staff_notes: noteDrafts[item.id] ?? "",
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-400 hover:bg-sky-500/20 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Mark Contacted
                        </button>
                      )}

                      {item.status !== "closed" && item.status !== "converted" && (
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() =>
                            updateEnquiry(item.id, {
                              status: "closed",
                              staff_notes: noteDrafts[item.id] ?? "",
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-300/40 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Close
                        </button>
                      )}

                      {item.handled_by_name && (
                        <span className="text-[11px] text-slate-400">
                          Updated by {item.handled_by_name}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
