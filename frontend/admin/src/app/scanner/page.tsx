"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  Keyboard,
  QrCode,
  RefreshCw,
  Search,
  Ticket,
  User,
  XCircle,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { apiFetch, formatCurrency } from "@/lib/api";

interface EventLite {
  id: string;
  name: string;
  status: string;
}

interface ScanBookedItemSummary {
  category_name: string;
  quantity: number;
}

interface ScanSiblingTicketSummary {
  ticket_code: string;
  category_name: string;
  attendee_name?: string | null;
  status: string;
  checked_in_at?: string | null;
}

interface ScanResponse {
  status: "VALID_TICKET" | "ALREADY_SCANNED" | "INVALID_TICKET";
  result: string;
  message: string;
  ticket_id?: string | null;
  ticket_code?: string | null;
  booking_reference?: string | null;
  attendee_name?: string | null;
  ticket_category?: string | null;
  entry_timestamp?: string | null;
  previous_checkin_timestamp?: string | null;
  previous_operator_name?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  payment_status?: string | null;
  is_complimentary?: boolean | null;
  final_amount?: string | null;
  paid_amount?: string | null;
  booking_total_tickets: number;
  booking_checked_in_count: number;
  booking_items: ScanBookedItemSummary[];
  booking_tickets: ScanSiblingTicketSummary[];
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

interface LiveStats {
  total_tickets_issued: number;
  total_checked_in: number;
  total_remaining: number;
  entry_percentage: number;
  latest_check_ins: CheckInLog[];
}

interface BookedTicketRow {
  id: string;
  ticket_code: string;
  booking_id: string;
  category_name?: string | null;
  attendee_name?: string | null;
  attendee_phone?: string | null;
  status: string;
  issued_at: string;
  checked_in_at?: string | null;
}

export default function AdminScannerPage() {
  const [events, setEvents] = useState<EventLite[]>([]);
  const [eventId, setEventId] = useState("");
  const [gateName, setGateName] = useState("Main Gate");
  const [stats, setStats] = useState<LiveStats | null>(null);
  const [bookedTickets, setBookedTickets] = useState<BookedTicketRow[]>([]);
  const [ticketSearch, setTicketSearch] = useState("");

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualToken, setManualToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<ScanResponse | null>(null);

  const qrRef = useRef<Html5Qrcode | null>(null);
  const lastTokenRef = useRef<{ token: string; ts: number }>({ token: "", ts: 0 });
  const busyRef = useRef(false);
  const eventIdRef = useRef(eventId);
  const gateNameRef = useRef(gateName);
  const ticketSearchRef = useRef(ticketSearch);

  useEffect(() => {
    eventIdRef.current = eventId;
  }, [eventId]);

  useEffect(() => {
    gateNameRef.current = gateName;
  }, [gateName]);

  useEffect(() => {
    ticketSearchRef.current = ticketSearch;
  }, [ticketSearch]);

  const loadData = useCallback(async (evId: string, searchQuery = "") => {
    if (!evId) return;
    try {
      const qs = new URLSearchParams({ event_id: evId, limit: "100" });
      if (searchQuery.trim()) qs.set("search", searchQuery.trim());
      const [sData, tData] = await Promise.all([
        apiFetch<LiveStats>(`/scanner/live-stats/${evId}`),
        apiFetch<BookedTicketRow[]>(`/tickets?${qs.toString()}`),
      ]);
      setStats(sData);
      setBookedTickets(tData);
    } catch {
      // ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    apiFetch<EventLite[]>("/scanner/events")
      .then((evs) => {
        setEvents(evs);
        if (evs.length > 0) {
          setEventId(evs[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!eventId) return;
    loadData(eventId, ticketSearch);
  }, [eventId, ticketSearch, loadData]);

  const playTone = (ok: boolean) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = ok ? "sine" : "sawtooth";
      osc.frequency.setValueAtTime(ok ? 920 : 220, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (ok ? 0.12 : 0.28));
    } catch {
      // ignore audio restrictions
    }
  };

  const submitQrToken = useCallback(
    async (rawToken: string) => {
      const trimmed = rawToken.trim();
      if (!trimmed || !eventIdRef.current || busyRef.current) return;

      const now = Date.now();
      if (
        lastTokenRef.current.token === trimmed &&
        now - lastTokenRef.current.ts < 2000
      ) {
        return;
      }
      lastTokenRef.current = { token: trimmed, ts: now };
      busyRef.current = true;
      setBusy(true);
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(35);
      }

      try {
        const res = await apiFetch<ScanResponse>("/scanner/check-in", {
          method: "POST",
          body: JSON.stringify({
            qr_token: trimmed,
            event_id: eventIdRef.current,
            gate_name: gateNameRef.current,
          }),
        });
        setLastResult(res);
        playTone(res.status === "VALID_TICKET");
        // Refresh counters & ticket table in background so verdict shows immediately
        void loadData(eventIdRef.current, ticketSearchRef.current);
      } catch (err) {
        setLastResult({
          status: "INVALID_TICKET",
          result: "error",
          message: err instanceof Error ? err.message : "Failed to validate QR",
          booking_total_tickets: 0,
          booking_checked_in_count: 0,
          booking_items: [],
          booking_tickets: [],
        });
        playTone(false);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [loadData]
  );

  const stopCamera = useCallback(async () => {
    if (qrRef.current) {
      try {
        if (qrRef.current.isScanning) {
          await qrRef.current.stop();
        }
        qrRef.current.clear();
      } catch {
        // ignore cleanup error
      }
      qrRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setCameraError(
        "HTTPS Required: Browsers require HTTPS or localhost for camera access."
      );
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera API unavailable in this browser. Use Manual QR Token input below.");
      return;
    }
    await stopCamera();
    try {
      const instance = new Html5Qrcode("admin-qr-reader", {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false,
      });
      qrRef.current = instance;
      await instance.start(
        { facingMode: "environment" },
        {
          fps: 25,
          disableFlip: false,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            const edge = Math.max(
              200,
              Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.78)
            );
            return { width: edge, height: edge };
          },
          videoConstraints: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        (decodedText) => {
          void submitQrToken(decodedText);
        },
        () => {}
      );
      setCameraActive(true);
    } catch (err) {
      setCameraActive(false);
      setCameraError(
        err instanceof Error
          ? `Camera access unavailable: ${err.message}`
          : "Camera permission denied."
      );
    }
  }, [stopCamera, submitQrToken]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitQrToken(manualToken);
    setManualToken("");
  };

  const handleScanImageFile = async (file: File | undefined) => {
    if (!file) return;
    setCameraError(null);
    try {
      const tempScanner = new Html5Qrcode("admin-qr-file-temp", {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false,
      });
      const decodedText = await tempScanner.scanFile(file, false);
      tempScanner.clear();
      await submitQrToken(decodedText);
    } catch {
      setLastResult({
        status: "INVALID_TICKET",
        result: "invalid",
        message: "Could not read a valid QR code from that image file.",
        booking_total_tickets: 0,
        booking_checked_in_count: 0,
        booking_items: [],
        booking_tickets: [],
      });
    }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Admin QR Ticket Scanner
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Single-use cryptographic QR validation. Duplicate scans are rejected automatically with full booking details.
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
            <select
              value={gateName}
              onChange={(e) => setGateName(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#121620] dark:text-white"
            >
              <option value="Main Gate">Main Gate</option>
              <option value="VIP Gate">VIP Gate</option>
              <option value="Beach Entry">Beach Entry</option>
              <option value="Backstage">Backstage</option>
            </select>
            <button
              type="button"
              onClick={() => loadData(eventId, ticketSearch)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        </div>

        {/* Live Counters */}
        {stats && (
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#121620]">
              <p className="text-xs text-slate-500">Total Issued</p>
              <p className="mt-1 text-2xl font-bold">{stats.total_tickets_issued}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#121620]">
              <p className="text-xs text-slate-500">Checked In</p>
              <p className="mt-1 text-2xl font-bold text-emerald-500">
                {stats.total_checked_in}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#121620]">
              <p className="text-xs text-slate-500">Remaining Outside</p>
              <p className="mt-1 text-2xl font-bold text-amber-500">
                {stats.total_remaining}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#121620]">
              <p className="text-xs text-slate-500">Entry Rate</p>
              <p className="mt-1 text-2xl font-bold text-brand-500">
                {stats.entry_percentage}%
              </p>
            </div>
          </div>
        )}

        {/* Scanner + Result Split */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Camera & Manual Scanner */}
          <div className="space-y-4 lg:col-span-5">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-black dark:border-white/10">
              <div id="admin-qr-reader" className="min-h-[300px] w-full" />
              {cameraActive && busy && (
                <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-xl border border-emerald-400/50 bg-emerald-950/90 px-3 py-2 text-center text-xs font-bold text-emerald-200 shadow-lg">
                  QR Grabbed — Verifying Pass...
                </div>
              )}
              {!cameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0D1017]/95 p-6 text-center text-white">
                  <QrCode className="h-12 w-12 text-brand-500" />
                  <h3 className="mt-3 text-base font-bold">Camera QR Scanner</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Scan generated PDF or mobile QR tickets. Each pass can be admitted only once.
                  </p>
                  {cameraError && (
                    <p className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                      {cameraError}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={startCamera}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 text-xs font-bold text-slate-950"
                  >
                    <Camera className="h-4 w-4" /> Enable Camera
                  </button>
                </div>
              )}
            </div>
            <div id="admin-qr-file-temp" className="hidden" />

            <div className="flex flex-wrap gap-2">
              {cameraActive && (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold dark:border-white/10"
                >
                  <CameraOff className="h-4 w-4" /> Stop Camera
                </button>
              )}
              <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold hover:bg-slate-50 dark:border-white/10 dark:bg-[#121620] dark:hover:bg-white/5">
                <ImageUp className="h-4 w-4 text-brand-500" />
                Scan QR Image File
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleScanImageFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            <form
              onSubmit={handleManualSubmit}
              className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#121620]"
            >
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <Keyboard className="h-4 w-4 text-brand-500" />
                Enter Ticket ID (TKT-...) or Scan QR Token
              </label>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  required
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="TKT-2026-XXXXXXXX or MCY1...."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-white/10 dark:bg-[#090B10]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-60"
                >
                  {busy ? "Checking..." : "Scan"}
                </button>
              </div>
            </form>
          </div>

          {/* Right: Scan Verification & Full Booking Details */}
          <div className="lg:col-span-7">
            {!lastResult ? (
              <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/50 p-8 text-center dark:border-white/10 dark:bg-[#121620]/50">
                <Ticket className="h-10 w-10 text-slate-400" />
                <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Awaiting QR Scan
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Point your camera at a ticket QR code or use a USB barcode scanner. Valid scans admit the guest once and display all tickets booked in their reservation.
                </p>
              </div>
            ) : (
              <div
                className={`rounded-2xl border-2 p-6 ${
                  lastResult.status === "VALID_TICKET"
                    ? "border-emerald-500 bg-emerald-500/10"
                    : "border-rose-500 bg-rose-500/10"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {lastResult.status === "VALID_TICKET" ? (
                      <CheckCircle2 className="h-10 w-10 shrink-0 text-emerald-500" />
                    ) : lastResult.status === "ALREADY_SCANNED" ? (
                      <AlertTriangle className="h-10 w-10 shrink-0 text-rose-500" />
                    ) : (
                      <XCircle className="h-10 w-10 shrink-0 text-rose-500" />
                    )}
                    <div>
                      <h3
                        className={`text-xl font-black tracking-tight ${
                          lastResult.status === "VALID_TICKET"
                            ? "text-emerald-500"
                            : "text-rose-500"
                        }`}
                      >
                        {lastResult.status === "VALID_TICKET"
                          ? "VALID TICKET — ADMITTED"
                          : lastResult.status === "ALREADY_SCANNED"
                          ? "ALREADY SCANNED — REJECTED"
                          : "INVALID OR CANCELLED TICKET"}
                      </h3>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {lastResult.message}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastResult(null)}
                    className="rounded-lg border border-white/15 px-3 py-1 text-xs font-semibold"
                  >
                    Clear
                  </button>
                </div>

                {lastResult.status === "ALREADY_SCANNED" &&
                  lastResult.previous_checkin_timestamp && (
                    <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
                      <span className="font-bold">First Checked In:</span>{" "}
                      {new Date(lastResult.previous_checkin_timestamp).toLocaleString()}
                      {lastResult.previous_operator_name
                        ? ` by ${lastResult.previous_operator_name}`
                        : ""}
                    </div>
                  )}

                {lastResult.ticket_code && (
                  <div className="mt-5 space-y-4">
                    {/* Scanned Ticket & Customer Info */}
                    <div className="grid gap-3 rounded-xl border border-white/10 bg-white/80 p-4 text-xs dark:bg-[#0B0E14] sm:grid-cols-2">
                      <div>
                        <span className="text-slate-500">Scanned Ticket ID</span>
                        <p className="font-mono text-sm font-bold">{lastResult.ticket_code}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">Pass Tier</span>
                        <p className="text-sm font-bold text-brand-500">
                          {lastResult.ticket_category}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Attendee / Customer</span>
                        <p className="flex items-center gap-1 font-semibold">
                          <User className="h-3.5 w-3.5 text-brand-500" />
                          {lastResult.attendee_name || lastResult.customer_name}
                        </p>
                        {lastResult.customer_phone && (
                          <p className="text-slate-500">{lastResult.customer_phone}</p>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-500">Booking Ref &amp; Payment</span>
                        <p className="font-mono font-bold">{lastResult.booking_reference}</p>
                        <p className="capitalize text-slate-500">
                          {lastResult.is_complimentary
                            ? "Complimentary"
                            : `${lastResult.payment_status?.replace("_", " ")} (${formatCurrency(
                                lastResult.paid_amount || 0
                              )} / ${formatCurrency(lastResult.final_amount || 0)})`}
                        </p>
                      </div>
                    </div>

                    {/* All Booked Passes & Sibling Tickets */}
                    <div className="rounded-xl border border-white/10 bg-white/80 p-4 dark:bg-[#0B0E14]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Booked Tickets in {lastResult.booking_reference}
                        </h4>
                        <span className="rounded-full bg-brand-500/15 px-2.5 py-0.5 text-xs font-bold text-brand-500">
                          {lastResult.booking_checked_in_count} of{" "}
                          {lastResult.booking_total_tickets} Checked In
                        </span>
                      </div>

                      {lastResult.booking_items.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {lastResult.booking_items.map((bi, idx) => (
                            <span
                              key={idx}
                              className="rounded-lg border border-white/10 bg-slate-100 px-2.5 py-1 text-xs font-semibold dark:bg-white/5"
                            >
                              {bi.category_name} × {bi.quantity}
                            </span>
                          ))}
                        </div>
                      )}

                      {lastResult.booking_tickets.length > 0 && (
                        <div className="mt-3 max-h-44 overflow-y-auto divide-y divide-white/5 text-xs">
                          {lastResult.booking_tickets.map((st) => (
                            <div
                              key={st.ticket_code}
                              className="flex items-center justify-between py-2"
                            >
                              <div>
                                <span className="font-mono font-semibold">{st.ticket_code}</span>{" "}
                                <span className="text-slate-500">
                                  ({st.category_name} — {st.attendee_name || "Guest"})
                                </span>
                              </div>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  st.status === "used"
                                    ? "bg-emerald-500/20 text-emerald-500"
                                    : st.status === "active"
                                    ? "bg-sky-500/20 text-sky-400"
                                    : "bg-rose-500/20 text-rose-400"
                                }`}
                              >
                                {st.status === "used"
                                  ? `Scanned ${
                                      st.checked_in_at
                                        ? new Date(st.checked_in_at).toLocaleTimeString()
                                        : ""
                                    }`
                                  : st.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* All Booked Tickets & Scan Status Table */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-base font-bold">
                All Booked Tickets &amp; Scan Status
              </h3>
              <p className="text-xs text-slate-500">
                Inspect every issued ticket, attendee, category, and whether it has already been scanned.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={ticketSearch}
                onChange={(e) => setTicketSearch(e.target.value)}
                placeholder="Search Ticket ID or guest..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs dark:border-white/10 dark:bg-[#090B10]"
              />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            {bookedTickets.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No tickets issued for this event yet. Create a booking in Manual Bookings to generate QR passes.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Ticket ID</th>
                    <th className="py-2.5 pr-4">Attendee</th>
                    <th className="py-2.5 pr-4">Phone</th>
                    <th className="py-2.5 pr-4">Category</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Checked In At</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {bookedTickets.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-4 font-mono font-bold">{t.ticket_code}</td>
                      <td className="py-2.5 pr-4 font-medium">{t.attendee_name || "—"}</td>
                      <td className="py-2.5 pr-4 text-slate-500">{t.attendee_phone || "—"}</td>
                      <td className="py-2.5 pr-4">{t.category_name || "—"}</td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            t.status === "used"
                              ? "bg-emerald-500/15 text-emerald-500"
                              : t.status === "active"
                              ? "bg-sky-500/15 text-sky-400"
                              : "bg-rose-500/15 text-rose-400"
                          }`}
                        >
                          {t.status === "used" ? "Already Scanned" : t.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-500">
                        {t.checked_in_at ? new Date(t.checked_in_at).toLocaleString() : "Not scanned yet"}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => submitQrToken(t.ticket_code)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            t.status === "active"
                              ? "bg-brand-500 text-slate-950"
                              : "border border-white/10 text-slate-400"
                          }`}
                        >
                          {t.status === "active" ? "Check In" : "Verify"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
