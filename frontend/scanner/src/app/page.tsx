"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Flashlight,
  History,
  ImageUp,
  Keyboard,
  LogOut,
  QrCode,
  RefreshCw,
  SwitchCamera,
  XCircle,
} from "lucide-react";
import {
  LiveStats,
  ScanResponse,
  ScannerAuthError,
  ScannerEvent,
  StaffUser,
  clearScannerAuth,
  getScannerAuth,
  scannerFetch,
} from "@/lib/api";
import {
  CameraDeviceInfo,
  QrStreamController,
  decodeQrFromFile,
  startQrCameraStream,
} from "@/lib/qrDecode";

function playBeep(success: boolean) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = success ? "sine" : "sawtooth";
    osc.frequency.setValueAtTime(success ? 880 : 220, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.16 : 0.35));
  } catch {
    // ignore audio restrictions
  }
}

export default function ScannerHomePage() {
  const router = useRouter();
  const [user, setUser] = useState<StaffUser | null>(null);
  const [events, setEvents] = useState<ScannerEvent[]>([]);
  const [eventId, setEventId] = useState("");
  const [gateName, setGateName] = useState("Main Gate");
  const [stats, setStats] = useState<LiveStats | null>(null);

  const [tab, setTab] = useState<"scan" | "history">("scan");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<CameraDeviceInfo[]>([]);
  const [activeCameraId, setActiveCameraId] = useState<string | undefined>(undefined);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(true);
  const [manualToken, setManualToken] = useState("");
  const [scanningBusy, setScanningBusy] = useState(false);
  const [resultOverlay, setResultOverlay] = useState<ScanResponse | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamCtrlRef = useRef<QrStreamController | null>(null);
  const lastScannedRef = useRef<{ token: string; ts: number }>({ token: "", ts: 0 });
  const busyRef = useRef(false);
  const overlayOpenRef = useRef(false);
  const eventIdRef = useRef(eventId);
  const gateNameRef = useRef(gateName);

  useEffect(() => {
    eventIdRef.current = eventId;
  }, [eventId]);

  useEffect(() => {
    gateNameRef.current = gateName;
  }, [gateName]);

  useEffect(() => {
    overlayOpenRef.current = resultOverlay !== null;
  }, [resultOverlay]);

  const loadStats = useCallback(async (evId: string) => {
    if (!evId) return;
    try {
      const data = await scannerFetch<LiveStats>(`/scanner/live-stats/${evId}`);
      setStats(data);
    } catch {
      // ignore transient errors
    }
  }, []);

  const loadEvents = useCallback(async (): Promise<string> => {
    setEventsLoading(true);
    setEventsError(null);
    try {
      const evs = await scannerFetch<ScannerEvent[]>("/scanner/events");
      setEvents(evs);
      if (evs.length > 0) {
        const chosen =
          eventIdRef.current && evs.some((e) => e.id === eventIdRef.current)
            ? eventIdRef.current
            : evs[0].id;
        eventIdRef.current = chosen;
        setEventId(chosen);
        void loadStats(chosen);
        return chosen;
      }
      setEventsError("No published events available for scanning.");
      return "";
    } catch (err) {
      if (err instanceof ScannerAuthError) {
        clearScannerAuth();
        router.replace("/login");
        return "";
      }
      setEventsError(err instanceof Error ? err.message : "Failed to load events.");
      return "";
    } finally {
      setEventsLoading(false);
    }
  }, [loadStats, router]);

  useEffect(() => {
    const { accessToken, user: cachedUser } = getScannerAuth();
    if (!accessToken || !cachedUser) {
      router.replace("/login");
      return;
    }
    setUser(cachedUser);
    void loadEvents();
  }, [router, loadEvents]);

  useEffect(() => {
    if (!eventId) return;
    loadStats(eventId);
    const id = setInterval(() => loadStats(eventId), 8000);
    return () => clearInterval(id);
  }, [eventId, loadStats]);

  const submitQrToken = useCallback(
    async (rawToken: string, options?: { manual?: boolean }): Promise<boolean> => {
      const trimmed = rawToken.trim();
      const isManual = options?.manual === true;
      if (!trimmed || busyRef.current) return false;
      if (!isManual && overlayOpenRef.current) return false;

      let activeEventId = eventIdRef.current;
      if (!activeEventId) {
        activeEventId = await loadEvents();
        if (!activeEventId) {
          setResultOverlay({
            status: "INVALID_TICKET",
            result: "error",
            message: "No active event loaded. Tap Retry or sign in again.",
          });
          playBeep(false);
          return false;
        }
      }

      const now = Date.now();
      if (
        !isManual &&
        lastScannedRef.current.token === trimmed &&
        now - lastScannedRef.current.ts < 2000
      ) {
        return false;
      }
      lastScannedRef.current = { token: trimmed, ts: now };
      busyRef.current = true;
      setScanningBusy(true);
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(35);
      }

      try {
        const res = await scannerFetch<ScanResponse>("/scanner/check-in", {
          method: "POST",
          body: JSON.stringify({
            qr_token: trimmed,
            event_id: activeEventId,
            gate_name: gateNameRef.current,
          }),
        });
        setResultOverlay(res);
        const isOk = res.status === "VALID_TICKET";
        playBeep(isOk);
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(isOk ? [80] : [120, 60, 120]);
        }
        // Refresh stats in background without delaying the instant verdict overlay
        void loadStats(activeEventId);
        return true;
      } catch (err) {
        if (err instanceof ScannerAuthError) {
          clearScannerAuth();
          router.replace("/login");
          return false;
        }
        setResultOverlay({
          status: "INVALID_TICKET",
          result: "error",
          message:
            err instanceof Error ? err.message : "Network error validating ticket",
        });
        playBeep(false);
        return true;
      } finally {
        busyRef.current = false;
        setScanningBusy(false);
      }
    },
    [loadEvents, loadStats, router]
  );

  const stopCamera = useCallback(async () => {
    if (streamCtrlRef.current) {
      streamCtrlRef.current.stop();
      streamCtrlRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  const startCamera = useCallback(
    async (preferredDeviceId?: string) => {
      setCameraError(null);
      setCameraStarting(true);
      await stopCamera();

      const videoEl = videoRef.current;
      if (!videoEl) {
        setCameraStarting(false);
        setCameraError("Scanner video surface not ready. Please try again.");
        return;
      }

      try {
        const ctrl = await startQrCameraStream(videoEl, {
          deviceId: preferredDeviceId,
          shouldScan: () => !busyRef.current && !overlayOpenRef.current,
          onDecode: (decodedText) => {
            void submitQrToken(decodedText);
          },
          onError: (msg) => {
            setCameraError(msg);
          },
          onCamerasDetected: (detected, activeId) => {
            setCameras(detected);
            if (activeId) setActiveCameraId(activeId);
          },
          onTorchSupport: (supported) => {
            setTorchSupported(supported);
          },
        });
        streamCtrlRef.current = ctrl;
        setCameraActive(true);
      } catch (err) {
        setCameraActive(false);
        setCameraError(
          err instanceof Error
            ? `Camera access unavailable: ${err.message}. Ensure HTTPS or localhost and grant camera permission.`
            : "Camera permission denied or unavailable on this device."
        );
      } finally {
        setCameraStarting(false);
      }
    },
    [stopCamera, submitQrToken]
  );

  const handleSwitchCamera = async () => {
    if (cameras.length < 2) return;
    const currentIdx = cameras.findIndex((c) => c.deviceId === activeCameraId);
    const nextCam = cameras[(currentIdx + 1) % cameras.length];
    if (nextCam) {
      setActiveCameraId(nextCam.deviceId);
      await startCamera(nextCam.deviceId);
    }
  };

  const handleToggleTorch = async () => {
    if (!streamCtrlRef.current) return;
    const next = !torchOn;
    const ok = await streamCtrlRef.current.setTorch(next);
    if (ok) setTorchOn(next);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const submitted = await submitQrToken(manualToken, { manual: true });
    if (submitted) {
      setManualToken("");
    }
  };

  const handleScanImageFile = async (file: File | undefined) => {
    if (!file) return;
    setCameraError(null);
    setScanningBusy(true);
    try {
      const decodedText = await decodeQrFromFile(file);
      if (!decodedText) {
        setResultOverlay({
          status: "INVALID_TICKET",
          result: "invalid",
          message:
            "Could not detect a QR code in that image. Try a clearer image or enter the Ticket ID.",
        });
        playBeep(false);
        return;
      }
      await submitQrToken(decodedText, { manual: true });
    } catch {
      setResultOverlay({
        status: "INVALID_TICKET",
        result: "invalid",
        message: "Could not read a valid QR code from that image file.",
      });
      playBeep(false);
    } finally {
      setScanningBusy(false);
    }
  };

  const handleLogout = async () => {
    await stopCamera();
    const { refreshToken } = getScannerAuth();
    try {
      await scannerFetch("/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
    } catch {
      // ignore network failure during sign-out
    }
    clearScannerAuth();
    router.replace("/login");
  };

  if (!user) return null;

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col bg-[#050608] text-white">
      {/* Top Bar */}
      <header className="flex items-center justify-between border-b border-white/10 bg-[#0B0E14] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#D4AF37] text-black">
            <QrCode className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold leading-tight text-white">
              {user.full_name}
            </p>
            <p className="text-[10px] uppercase tracking-wider text-[#D4AF37]">
              {gateName}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-medium text-slate-300"
        >
          <LogOut className="h-3.5 w-3.5" />
          Exit
        </button>
      </header>

      {/* Event & Gate Controls + Live Check-In Bar */}
      <div className="space-y-2.5 border-b border-white/10 bg-[#0A0D13] px-4 py-3">
        <div className="grid grid-cols-2 gap-2">
          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#050608] px-3 py-2 text-xs font-semibold text-white"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>
          <select
            value={gateName}
            onChange={(e) => setGateName(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#050608] px-3 py-2 text-xs font-semibold text-white"
          >
            <option value="Main Gate">Main Gate</option>
            <option value="VIP Gate">VIP Gate</option>
            <option value="Marina Gate">Marina Gate</option>
            <option value="Backstage Gate">Backstage Gate</option>
          </select>
        </div>

        {eventsError && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <span>{eventsError}</span>
            <button
              type="button"
              onClick={() => void loadEvents()}
              className="rounded-lg bg-rose-500/20 px-2.5 py-1 font-semibold text-white"
            >
              Retry
            </button>
          </div>
        )}

        {!eventsError && eventsLoading && events.length === 0 && (
          <div className="rounded-xl border border-white/10 bg-[#121620] px-3 py-2 text-xs text-slate-400">
            Loading active event...
          </div>
        )}

        {stats && (
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#121620] px-3.5 py-2 text-xs">
            <span className="text-slate-400">Live Check-Ins</span>
            <span className="font-bold text-emerald-400">
              {stats.total_checked_in} / {stats.total_tickets_issued} ({stats.entry_percentage}%)
            </span>
          </div>
        )}
      </div>

      {/* Main Content */}
      <main className="flex-1 p-4">
        {tab === "scan" ? (
          <div className="space-y-4">
            {/* Scanner Viewport */}
            <div className="relative overflow-hidden rounded-3xl border-2 border-white/15 bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="h-[320px] w-full bg-black object-cover"
              />

              {cameraActive && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative h-56 w-56">
                    <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-xl border-l-4 border-t-4 border-[#D4AF37]" />
                    <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-xl border-r-4 border-t-4 border-[#D4AF37]" />
                    <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-4 border-l-4 border-[#D4AF37]" />
                    <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-xl border-b-4 border-r-4 border-[#D4AF37]" />
                  </div>
                </div>
              )}

              {cameraActive && scanningBusy && !resultOverlay && (
                <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-xl border border-emerald-400/50 bg-emerald-950/90 px-3 py-2 text-center text-xs font-bold text-emerald-200 shadow-lg">
                  QR Grabbed — Checking Ticket...
                </div>
              )}

              {!cameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0E14]/95 p-6 text-center">
                  <Camera className="h-12 w-12 text-[#D4AF37]" />
                  <h2 className="mt-3 text-base font-bold">
                    Ready to Scan QR Passes
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Tap below to activate camera for high-speed gate entry.
                  </p>
                  {cameraError && (
                    <p className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                      {cameraError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={() => void startCamera(activeCameraId)}
                    className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-[#D4AF37] px-6 py-3.5 text-sm font-bold text-black disabled:opacity-60"
                  >
                    <Camera className="h-4 w-4" />
                    {cameraStarting ? "Starting Camera..." : "Enable Camera Scanner"}
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {cameraActive && (
                <button
                  type="button"
                  onClick={() => void stopCamera()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#121620] py-3 text-xs font-semibold text-slate-200"
                >
                  <CameraOff className="h-4 w-4" /> Pause Camera
                </button>
              )}
              {cameraActive && cameras.length > 1 && (
                <button
                  type="button"
                  onClick={() => void handleSwitchCamera()}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#121620] px-3.5 py-3 text-xs font-semibold text-slate-200"
                >
                  <SwitchCamera className="h-4 w-4 text-[#D4AF37]" /> Switch Cam
                </button>
              )}
              {cameraActive && torchSupported && (
                <button
                  type="button"
                  onClick={() => void handleToggleTorch()}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-3 text-xs font-semibold ${
                    torchOn
                      ? "border-[#D4AF37] bg-[#D4AF37] text-black"
                      : "border-white/15 bg-[#121620] text-slate-200"
                  }`}
                >
                  <Flashlight className="h-4 w-4" /> Light
                </button>
              )}
              <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0D1017] py-3 text-xs font-semibold text-slate-200 hover:bg-[#151A26]">
                <ImageUp className="h-4 w-4 text-[#D4AF37]" />
                Scan QR Image File
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleScanImageFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            {/* Enter Unique Ticket ID or QR Token */}
            <div className="rounded-2xl border border-white/10 bg-[#0D1017] p-4">
              <button
                type="button"
                onClick={() => setManualOpen((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-semibold text-slate-200"
              >
                <span className="flex items-center gap-2">
                  <Keyboard className="h-4 w-4 text-[#D4AF37]" />
                  Enter Unique Ticket ID (TKT-...) or QR Token
                </span>
                <span className="text-slate-400">{manualOpen ? "Hide" : "Open"}</span>
              </button>

              {manualOpen && (
                <form onSubmit={handleManualSubmit} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    required
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value)}
                    placeholder="TKT-2026-XXXXXXXX or MCY1...."
                    className="flex-1 rounded-xl border border-white/15 bg-[#050608] px-3 py-2.5 font-mono text-xs text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={scanningBusy}
                    className="rounded-xl bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-black disabled:opacity-60"
                  >
                    {scanningBusy ? "Checking..." : "Validate"}
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Recent Gate Scans</h2>
              <button
                type="button"
                onClick={() => loadStats(eventId)}
                className="inline-flex items-center gap-1 text-xs text-[#D4AF37]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
            </div>
            {!stats || stats.latest_check_ins.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No scans recorded for this event yet.
              </p>
            ) : (
              stats.latest_check_ins.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0D1017] p-3.5"
                >
                  <div>
                    <p className="text-sm font-bold">
                      {item.attendee_name || "Unknown Pass"}
                    </p>
                    <p className="font-mono text-xs text-slate-400">
                      {item.ticket_code || "Unrecognized"} • {item.category_name || "—"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {new Date(item.scanned_at).toLocaleTimeString()} • {item.gate_name || "Gate"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                      item.result === "valid"
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-rose-500/20 text-rose-400"
                    }`}
                  >
                    {item.result.replace("_", " ")}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* Bottom Nav */}
      <nav className="grid grid-cols-2 border-t border-white/10 bg-[#0B0E14]">
        <button
          type="button"
          onClick={() => setTab("scan")}
          className={`flex items-center justify-center gap-2 py-3.5 text-xs font-bold ${
            tab === "scan" ? "text-[#D4AF37]" : "text-slate-400"
          }`}
        >
          <QrCode className="h-4 w-4" /> Scanner
        </button>
        <button
          type="button"
          onClick={() => setTab("history")}
          className={`flex items-center justify-center gap-2 py-3.5 text-xs font-bold ${
            tab === "history" ? "text-[#D4AF37]" : "text-slate-400"
          }`}
        >
          <History className="h-4 w-4" /> Entry History
        </button>
      </nav>

      {/* Full-Screen High-Contrast Scan Result Overlay */}
      {resultOverlay && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-between p-6 text-center ${
            resultOverlay.status === "VALID_TICKET"
              ? "bg-emerald-600 text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          <div />
          <div className="max-w-sm space-y-4">
            {resultOverlay.status === "VALID_TICKET" ? (
              <CheckCircle2 className="mx-auto h-24 w-24" />
            ) : resultOverlay.status === "ALREADY_SCANNED" ? (
              <AlertTriangle className="mx-auto h-24 w-24" />
            ) : (
              <XCircle className="mx-auto h-24 w-24" />
            )}

            <h2 className="text-3xl font-black tracking-tight">
              {resultOverlay.status === "VALID_TICKET"
                ? "VALID TICKET"
                : resultOverlay.status === "ALREADY_SCANNED"
                ? "ALREADY SCANNED"
                : "INVALID OR CANCELLED"}
            </h2>
            <p className="text-sm font-medium opacity-90">{resultOverlay.message}</p>

            {(resultOverlay.attendee_name ||
              resultOverlay.ticket_code ||
              resultOverlay.previous_checkin_timestamp) && (
              <div className="rounded-2xl bg-black/25 p-5 text-left text-sm space-y-2">
                {resultOverlay.attendee_name && (
                  <div>
                    <span className="text-xs uppercase opacity-75">Attendee</span>
                    <p className="text-lg font-bold">{resultOverlay.attendee_name}</p>
                  </div>
                )}
                {resultOverlay.ticket_category && (
                  <div>
                    <span className="text-xs uppercase opacity-75">Category</span>
                    <p className="font-bold">{resultOverlay.ticket_category}</p>
                  </div>
                )}
                {resultOverlay.ticket_code && (
                  <div>
                    <span className="text-xs uppercase opacity-75">Ticket ID</span>
                    <p className="font-mono font-bold">{resultOverlay.ticket_code}</p>
                  </div>
                )}
                {resultOverlay.booking_reference && (
                  <div>
                    <span className="text-xs uppercase opacity-75">Booking Ref</span>
                    <p className="font-mono">
                      {resultOverlay.booking_reference}
                      {resultOverlay.booking_total_tickets
                        ? ` (${resultOverlay.booking_checked_in_count || 0}/${resultOverlay.booking_total_tickets} checked in)`
                        : ""}
                    </p>
                  </div>
                )}
                {resultOverlay.booking_items && resultOverlay.booking_items.length > 0 && (
                  <div>
                    <span className="text-xs uppercase opacity-75">Booked Passes</span>
                    <p className="font-semibold">
                      {resultOverlay.booking_items
                        .map((i) => `${i.category_name} ×${i.quantity}`)
                        .join(", ")}
                    </p>
                  </div>
                )}
                {resultOverlay.entry_timestamp && (
                  <div>
                    <span className="text-xs uppercase opacity-75">Checked In At</span>
                    <p>{new Date(resultOverlay.entry_timestamp).toLocaleTimeString()}</p>
                  </div>
                )}
                {resultOverlay.previous_checkin_timestamp && (
                  <div className="border-t border-white/20 pt-2">
                    <span className="text-xs uppercase opacity-75">Previous Scan</span>
                    <p className="font-bold">
                      {new Date(resultOverlay.previous_checkin_timestamp).toLocaleString()}
                    </p>
                    {resultOverlay.previous_operator_name && (
                      <p className="text-xs opacity-90">
                        Scanned by: {resultOverlay.previous_operator_name}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setResultOverlay(null)}
            className="w-full max-w-sm rounded-2xl bg-white py-4 text-base font-black text-black shadow-xl active:scale-[0.99]"
          >
            Scan Next Guest
          </button>
        </div>
      )}
    </div>
  );
}
