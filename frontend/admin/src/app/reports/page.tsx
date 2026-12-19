"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AdminShell } from "@/components/AdminShell";
import { apiFetch, downloadProtectedFile, formatCurrency } from "@/lib/api";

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

interface OverviewReport {
  event_id: string | null;
  event_name: string | null;
  total_tickets_available: number;
  total_tickets_issued: number;
  total_confirmed_bookings: number;
  total_attendees_checked_in: number;
  total_revenue_recorded: string;
  pending_payments_amount: string;
  complimentary_tickets: number;
  category_breakdown: CategoryStat[];
}

export default function ReportsPage() {
  const [report, setReport] = useState<OverviewReport | null>(null);

  useEffect(() => {
    apiFetch<OverviewReport>("/reports/overview")
      .then(setReport)
      .catch(() => {});
  }, []);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Sales, Revenue &amp; Attendance Reports
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Exportable category revenue, utilization, and check-in performance.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => downloadProtectedFile("/reports/export/bookings", "bookings_report.csv")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              <Download className="h-3.5 w-3.5" /> Export Bookings CSV
            </button>
            {report?.event_id && (
              <button
                type="button"
                onClick={() =>
                  downloadProtectedFile(
                    `/scanner/export-logs/${report.event_id}`,
                    "attendance_logs.csv"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold dark:border-white/10"
              >
                <Download className="h-3.5 w-3.5" /> Export Attendance CSV
              </button>
            )}
          </div>
        </div>

        {report && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
            <h3 className="text-base font-bold">Revenue by Ticket Category</h3>
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={report.category_breakdown.map((c) => ({
                    name: c.category_name,
                    revenue: Number(c.revenue),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                  <YAxis stroke="#94A3B8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F1219",
                      borderColor: "rgba(255,255,255,0.1)",
                      borderRadius: 12,
                      color: "#fff",
                    }}
                  />
                  <Bar dataKey="revenue" name="Revenue (INR)" fill="#D4AF37" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-4 border-t border-white/10 pt-5 text-sm">
              <div>
                <p className="text-xs text-slate-500">Confirmed Bookings</p>
                <p className="text-xl font-bold">{report.total_confirmed_bookings}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Net Collected Revenue</p>
                <p className="text-xl font-bold text-emerald-500">
                  {formatCurrency(report.total_revenue_recorded)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Pending Receivables</p>
                <p className="text-xl font-bold text-amber-500">
                  {formatCurrency(report.pending_payments_amount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Checked-In / Issued</p>
                <p className="text-xl font-bold">
                  {report.total_attendees_checked_in} / {report.total_tickets_issued}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
