"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Download, Radio, RefreshCw, ShieldAlert } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { API_URL, apiFetch, downloadProtectedFile, getStoredTokens } from "@/lib/api";

interface CategoryEntryStat {
  category_id: string;
  category_name: string;
  issued: number;
  checked_in: number;
  remaining: number;
  entry_percentage: number;
}

interface ScannerEntryStat {
  operator_id: string;
  operator_name: string;
  gate_name?: string | null;
  valid_scans: number;
  duplicate_attempts: number;
  invalid_attempts: number;
}

interface CheckInLog {
  id: string;
  ticket_code?: string | null;
  booking_reference?: string | null;
  attendee_name?: string | null;
  category_name?: string | null;
  scanned_by_name: string;
  result: string;
  gate_name?: string | null;
  scanned_at: string;
}

interface LiveEntryStats {
  event_id: string;
  event_name: string;
  total_tickets_issued: number;
  total_checked_in: number;
  total_remaining: number;
  entry_percentage: number;
  category_stats: CategoryEntryStat[];
  scanner_stats: ScannerEntryStat[];
  latest_check_ins: CheckInLog[];
}

interface EventLite {
  id: string;
  name: string;
}

export default function LiveEntryPage() {
  const [events, setEvents] = useState<EventLite[]>([]);
  const [eventId, setEventId] = useState("");
  const [stats, setStats] = useState<LiveEntryStats | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const loadStats = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const data = await apiFetch<LiveEntryStats>(`/scanner/live-stats/${id}`);
      setStats(data);
    } catch {
      // ignore transient polling failure
    }
  }, []);

  useEffect(() => {
    apiFetch<EventLite[]>("/events")
      .then((evs) => {
        setEvents(evs);
        if (evs.length > 0) setEventId(evs[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!eventId) return;
    loadStats(eventId);
    const interval = setInterval(() => loadStats(eventId), 6000);

    // WebSocket live push (authenticated with JWT)
    const wsBase = API_URL.startsWith("http")
      ? API_URL.replace(/^http/, "ws")
      : `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}${API_URL}`;
    const { accessToken } = getStoredTokens();
    let ws: WebSocket | null = null;
    if (accessToken) {
      try {
        ws = new WebSocket(
          `${wsBase}/ws/events/${eventId}/entry?token=${encodeURIComponent(accessToken)}`
        );
        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => setWsConnected(false);
        ws.onmessage = () => loadStats(eventId);
      } catch {
        setWsConnected(false);
      }
    }

    return () => {
      clearInterval(interval);
      ws?.close();
    };
  }, [eventId, loadStats]);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                Live Entry Management
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  wsConnected
                    ? "bg-emerald-500/15 text-emerald-500"
                    : "bg-slate-500/15 text-slate-400"
                }`}
              >
                <Radio className="h-3 w-3" />
                {wsConnected ? "Live Stream Active" : "Auto-Polling"}
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Monitor real-time gate check-ins, category arrival progress, and scanner operators.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {events.length > 0 && (
              <select
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#121620] dark:text-white"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => loadStats(eventId)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            {eventId && (
              <button
                type="button"
                onClick={() =>
                  downloadProtectedFile(
                    `/scanner/export-logs/${eventId}`,
                    `entry_logs_${eventId}.csv`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-3.5 py-2 text-xs font-semibold text-slate-950"
              >
                <Download className="h-3.5 w-3.5" /> Export Entry Logs
              </button>
            )}
          </div>
        </div>

        {stats && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121620]">
                <p className="text-xs text-slate-500">Total Tickets Issued</p>
                <p className="mt-2 text-3xl font-bold">{stats.total_tickets_issued}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121620]">
                <p className="text-xs text-slate-500">Checked-In Attendees</p>
                <p className="mt-2 text-3xl font-bold text-emerald-500">
                  {stats.total_checked_in}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121620]">
                <p className="text-xs text-slate-500">Remaining Outside</p>
                <p className="mt-2 text-3xl font-bold text-amber-500">
                  {stats.total_remaining}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121620]">
                <p className="text-xs text-slate-500">Entry Percentage</p>
                <p className="mt-2 text-3xl font-bold text-brand-500">
                  {stats.entry_percentage}%
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
                <h3 className="text-base font-bold">Category-Wise Entry</h3>
                <div className="mt-4 space-y-4">
                  {stats.category_stats.map((c) => (
                    <div key={c.category_id}>
                      <div className="flex justify-between text-xs font-medium">
                        <span>{c.category_name}</span>
                        <span>
                          {c.checked_in} / {c.issued} ({c.entry_percentage}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${Math.min(100, c.entry_percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
                <h3 className="text-base font-bold">Scanner Operator Stats</h3>
                {stats.scanner_stats.length === 0 ? (
                  <p className="mt-4 text-xs text-slate-500">
                    No gate scans recorded yet for this event.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-slate-500 uppercase">
                          <th className="py-2">Operator</th>
                          <th className="py-2">Gate</th>
                          <th className="py-2">Valid</th>
                          <th className="py-2">Duplicate</th>
                          <th className="py-2">Invalid</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {stats.scanner_stats.map((s) => (
                          <tr key={s.operator_id}>
                            <td className="py-2.5 font-semibold">{s.operator_name}</td>
                            <td className="py-2.5">{s.gate_name || "Main"}</td>
                            <td className="py-2.5 font-bold text-emerald-500">{s.valid_scans}</td>
                            <td className="py-2.5 text-amber-500">{s.duplicate_attempts}</td>
                            <td className="py-2.5 text-rose-500">{s.invalid_attempts}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
              <h3 className="flex items-center gap-2 text-base font-bold">
                <Activity className="h-4 w-4 text-brand-500" />
                Latest Gate Check-Ins
              </h3>
              {stats.latest_check_ins.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">Waiting for first gate arrival...</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 uppercase text-slate-500">
                        <th className="py-2.5 pr-4">Time</th>
                        <th className="py-2.5 pr-4">Result</th>
                        <th className="py-2.5 pr-4">Ticket ID</th>
                        <th className="py-2.5 pr-4">Attendee</th>
                        <th className="py-2.5 pr-4">Category</th>
                        <th className="py-2.5">Operator / Gate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {stats.latest_check_ins.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-4 text-slate-500">
                            {new Date(log.scanned_at).toLocaleTimeString()}
                          </td>
                          <td className="py-2.5 pr-4">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold uppercase ${
                                log.result === "valid"
                                  ? "bg-emerald-500/15 text-emerald-500"
                                  : "bg-rose-500/15 text-rose-500"
                              }`}
                            >
                              {log.result !== "valid" && <ShieldAlert className="h-3 w-3" />}
                              {log.result.replace("_", " ")}
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 font-mono">{log.ticket_code || "Unknown"}</td>
                          <td className="py-2.5 pr-4 font-medium">{log.attendee_name || "—"}</td>
                          <td className="py-2.5 pr-4">{log.category_name || "—"}</td>
                          <td className="py-2.5">
                            {log.scanned_by_name} {log.gate_name ? `(${log.gate_name})` : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
