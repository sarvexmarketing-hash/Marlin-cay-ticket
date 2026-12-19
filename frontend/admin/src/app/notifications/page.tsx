"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Mail, MessageCircle, RefreshCw, X } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/api";

interface NotificationLog {
  id: string;
  booking_id: string;
  channel: string;
  recipient: string;
  template_name?: string | null;
  subject?: string | null;
  status: string;
  provider_message_id?: string | null;
  error_message?: string | null;
  sent_at?: string | null;
  delivered_at?: string | null;
  created_at: string;
}

export default function NotificationsPage() {
  const { hasPermission } = useAuth();
  const [logs, setLogs] = useState<NotificationLog[]>([]);
  const [channelFilter, setChannelFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (channelFilter) qs.set("channel", channelFilter);
      if (statusFilter) qs.set("status", statusFilter);
      const data = await apiFetch<NotificationLog[]>(`/notifications?${qs.toString()}`);
      setLogs(data);
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Failed to load logs" });
    } finally {
      setLoading(false);
    }
  }, [channelFilter, statusFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleResend = async (id: string) => {
    try {
      const res = await apiFetch<NotificationLog>(`/notifications/${id}/resend`, {
        method: "POST",
      });
      if (res.status === "failed") {
        setFeedback({ type: "err", msg: `Resend failed: ${res.error_message || "Unknown error"}` });
      } else {
        setFeedback({ type: "ok", msg: `Notification re-dispatched (status: ${res.status}).` });
      }
      await loadLogs();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Resend failed" });
    }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              WhatsApp &amp; Email Delivery Logs
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Track genuine provider delivery status and resend failed customer notifications.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-[#121620]"
            >
              <option value="">All Channels</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="email">Email</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-[#121620]"
            >
              <option value="">All Statuses</option>
              <option value="sent">Sent</option>
              <option value="delivered">Delivered</option>
              <option value="failed">Failed</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>

        {feedback && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                : "border-rose-500/30 bg-rose-500/10 text-rose-500"
            }`}
          >
            <span>{feedback.msg}</span>
            <button type="button" onClick={() => setFeedback(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121620]">
          {loading ? (
            <div className="h-40 animate-pulse rounded-xl bg-white/5" />
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              <Bell className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              No notifications dispatched yet. Send tickets directly from any booking detail view.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 uppercase text-slate-500">
                    <th className="py-3 pr-4">Time</th>
                    <th className="py-3 pr-4">Channel</th>
                    <th className="py-3 pr-4">Recipient</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4">Provider ID / Error</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-3 pr-4 text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-1 font-semibold capitalize">
                          {log.channel === "whatsapp" ? (
                            <MessageCircle className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Mail className="h-3.5 w-3.5 text-sky-400" />
                          )}
                          {log.channel}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-medium">{log.recipient || "—"}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold uppercase ${
                            log.status === "delivered" || log.status === "sent"
                              ? "bg-emerald-500/15 text-emerald-500"
                              : log.status === "failed"
                              ? "bg-rose-500/15 text-rose-500"
                              : "bg-amber-500/15 text-amber-500"
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="max-w-sm truncate py-3 pr-4 text-slate-500">
                        {log.error_message || log.provider_message_id || "—"}
                      </td>
                      <td className="py-3 text-right">
                        {log.status === "failed" && hasPermission("notifications:send") && (
                          <button
                            type="button"
                            onClick={() => handleResend(log.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 font-semibold hover:bg-white/5"
                          >
                            <RefreshCw className="h-3 w-3" /> Resend
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
