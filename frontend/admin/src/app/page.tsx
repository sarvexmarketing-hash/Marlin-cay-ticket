"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Gift,
  IndianRupee,
  Plus,
  Ticket,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AdminShell } from "@/components/AdminShell";
import { apiFetch, formatCurrency } from "@/lib/api";

interface CategoryStat {
  category_id: string;
  category_name: string;
  price: string;
  total_allocated: number;
  issued_quantity: number;
  remaining_quantity: number;
  revenue: string;
  utilization_percentage: number;
}

interface DailyTrend {
  date: string;
  bookings_count: number;
  tickets_count: number;
  revenue: string;
}

interface OverviewMetrics {
  event_id: string | null;
  event_name: string | null;
  total_tickets_available: number;
  total_tickets_issued: number;
  total_confirmed_bookings: number;
  total_attendees_checked_in: number;
  remaining_ticket_capacity: number;
  total_revenue_recorded: string;
  pending_payments_amount: string;
  pending_payments_count: number;
  complimentary_tickets: number;
  today_bookings: number;
  category_breakdown: CategoryStat[];
  daily_trends: DailyTrend[];
}

interface EventLite {
  id: string;
  name: string;
  status: string;
}

export default function AdminOverviewPage() {
  const [events, setEvents] = useState<EventLite[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<EventLite[]>("/events")
      .then((evs) => {
        setEvents(evs);
        if (evs.length > 0 && !selectedEventId) {
          setSelectedEventId(evs[0].id);
        }
      })
      .catch(() => {});
  }, [selectedEventId]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const qs = selectedEventId ? `?event_id=${selectedEventId}` : "";
    apiFetch<OverviewMetrics>(`/reports/overview${qs}`)
      .then((data) => setMetrics(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [selectedEventId]);

  const kpis = metrics
    ? [
        {
          label: "Total Tickets Available",
          value: metrics.total_tickets_available.toLocaleString(),
          sub: `${metrics.remaining_ticket_capacity.toLocaleString()} remaining`,
          icon: Ticket,
        },
        {
          label: "Total Tickets Issued",
          value: metrics.total_tickets_issued.toLocaleString(),
          sub: `${metrics.total_confirmed_bookings} confirmed bookings`,
          icon: CheckCircle2,
        },
        {
          label: "Attendees Checked In",
          value: metrics.total_attendees_checked_in.toLocaleString(),
          sub:
            metrics.total_tickets_issued > 0
              ? `${Math.round(
                  (metrics.total_attendees_checked_in /
                    metrics.total_tickets_issued) *
                    100
                )}% arrival rate`
              : "0% arrival rate",
          icon: Activity,
        },
        {
          label: "Total Revenue Recorded",
          value: formatCurrency(metrics.total_revenue_recorded),
          sub: "Net collected payments",
          icon: IndianRupee,
        },
        {
          label: "Pending Payments",
          value: formatCurrency(metrics.pending_payments_amount),
          sub: `${metrics.pending_payments_count} bookings awaiting balance`,
          icon: Clock,
        },
        {
          label: "Complimentary Tickets",
          value: metrics.complimentary_tickets.toLocaleString(),
          sub: "Organizer guest list",
          icon: Gift,
        },
        {
          label: "Today's Bookings",
          value: metrics.today_bookings.toLocaleString(),
          sub: "Created since 00:00 UTC",
          icon: TrendingUp,
        },
        {
          label: "Remaining Capacity",
          value: metrics.remaining_ticket_capacity.toLocaleString(),
          sub: "Open across active tiers",
          icon: Users,
        },
      ]
    : [];

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Dashboard Overview
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Real-time ticket inventory, manual booking revenue, and entry metrics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {events.length > 0 && (
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 dark:border-white/10 dark:bg-[#121620] dark:text-white"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.status})
                  </option>
                ))}
              </select>
            )}
            <Link
              href="/bookings?new=1"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-brand-500/90"
            >
              <Plus className="h-4 w-4" />
              New Manual Booking
            </Link>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-500">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#121620]"
              />
            ))}
          </div>
        ) : metrics ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {kpis.map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={kpi.label}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#121620]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {kpi.label}
                      </span>
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-500">
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="mt-2.5 text-2xl font-bold text-slate-900 dark:text-white">
                      {kpi.value}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {kpi.sub}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Tickets Issued vs Allocated by Category
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Live inventory utilization across ticket tiers
                </p>
                <div className="mt-5 h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics.category_breakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                      <XAxis dataKey="category_name" stroke="#94A3B8" fontSize={12} />
                      <YAxis stroke="#94A3B8" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0F1219",
                          borderColor: "rgba(255,255,255,0.1)",
                          borderRadius: 12,
                          color: "#fff",
                        }}
                      />
                      <Bar dataKey="issued_quantity" name="Issued" fill="#D4AF37" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="remaining_quantity" name="Remaining" fill="#334155" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  14-Day Booking &amp; Revenue Trend
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Daily collected revenue from manual bookings
                </p>
                <div className="mt-5 h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={metrics.daily_trends.map((d) => ({
                        ...d,
                        revenueNum: Number(d.revenue),
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                      <XAxis dataKey="date" stroke="#94A3B8" fontSize={11} />
                      <YAxis stroke="#94A3B8" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0F1219",
                          borderColor: "rgba(255,255,255,0.1)",
                          borderRadius: 12,
                          color: "#fff",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenueNum"
                        name="Revenue (INR)"
                        stroke="#D4AF37"
                        fill="#D4AF37"
                        fillOpacity={0.2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Category Utilization Table */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Category Breakdown &amp; Utilization
              </h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-white/10 dark:text-slate-400">
                      <th className="py-3 pr-4">Category</th>
                      <th className="py-3 pr-4">Price</th>
                      <th className="py-3 pr-4">Allocated</th>
                      <th className="py-3 pr-4">Issued</th>
                      <th className="py-3 pr-4">Remaining</th>
                      <th className="py-3 pr-4">Revenue</th>
                      <th className="py-3">Utilization</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                    {metrics.category_breakdown.map((cat) => (
                      <tr key={cat.category_id}>
                        <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">
                          {cat.category_name}
                        </td>
                        <td className="py-3 pr-4">{formatCurrency(cat.price)}</td>
                        <td className="py-3 pr-4">{cat.total_allocated}</td>
                        <td className="py-3 pr-4 font-medium text-emerald-600 dark:text-emerald-400">
                          {cat.issued_quantity}
                        </td>
                        <td className="py-3 pr-4">{cat.remaining_quantity}</td>
                        <td className="py-3 pr-4 font-medium">
                          {formatCurrency(cat.revenue)}
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                              <div
                                className="h-full rounded-full bg-brand-500"
                                style={{ width: `${Math.min(100, cat.utilization_percentage)}%` }}
                              />
                            </div>
                            <span className="text-xs text-slate-500">
                              {cat.utilization_percentage}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AdminShell>
  );
}
