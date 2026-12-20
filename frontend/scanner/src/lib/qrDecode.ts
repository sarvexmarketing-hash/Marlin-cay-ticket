import jsQR from "jsqr";

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export interface QrStreamOptions {
  deviceId?: string;
  shouldScan?: () => boolean;
  onDecode: (text: string) => void;
  onError?: (message: string) => void;
  onCamerasDetected?: (devices: CameraDeviceInfo[], activeDeviceId?: string) => void;
  onTorchSupport?: (supported: boolean) => void;
}

export interface QrStreamController {
  stop: () => void;
  setTorch: (enabled: boolean) => Promise<boolean>;
}

interface NativeBarcode {
  rawValue?: string;
}

interface NativeBarcodeDetector {
  detect: (source: CanvasImageSource | HTMLVideoElement) => Promise<NativeBarcode[]>;
}

async function createNativeQrDetector(): Promise<NativeBarcodeDetector | null> {
  if (typeof window === "undefined") return null;
  const ctor = (
    window as unknown as {
      BarcodeDetector?: {
        new (opts?: { formats?: string[] }): NativeBarcodeDetector;
        getSupportedFormats?: () => Promise<string[]>;
      };
    }
  ).BarcodeDetector;
  if (!ctor) return null;
  try {
    if (typeof ctor.getSupportedFormats === "function") {
      const supported = await ctor.getSupportedFormats();
      if (!supported.includes("qr_code")) return null;
    }
    return new ctor({ formats: ["qr_code"] });
  } catch {
    return null;
  }
}

async function openPreferredCameraStream(preferredDeviceId?: string): Promise<MediaStream> {
  const attempts: MediaStreamConstraints[] = preferredDeviceId
    ? [
        {
          video: {
            deviceId: { exact: preferredDeviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        { video: { deviceId: { ideal: preferredDeviceId } }, audio: false },
        { video: true, audio: false },
      ]
    : [
        {
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        {
          video: { facingMode: "environment" },
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

  let lastErr: unknown = null;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastErr = err;
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Unable to access camera.");
}

function decodeCanvasWithJsQr(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dw: number,
  dh: number
): string | null {
  if (dw < 16 || dh < 16) return null;
  if (canvas.width !== dw) canvas.width = dw;
  if (canvas.height !== dh) canvas.height = dh;
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);
  const imageData = ctx.getImageData(0, 0, dw, dh);
  const result = jsQR(imageData.data, dw, dh, {
    inversionAttempts: "attemptBoth",
  });
  return result?.data?.trim() || null;
}

export async function startQrCameraStream(
  videoEl: HTMLVideoElement,
  options: QrStreamOptions
): Promise<QrStreamController> {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    throw new Error("HTTPS Required: Browsers require HTTPS or localhost for camera access.");
  }
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera API unavailable in this browser. Use Unique Ticket ID entry below.");
  }

  let stopped = false;
  let stream: MediaStream | null = null;
  let rafId = 0;

  try {
    stream = await openPreferredCameraStream(options.deviceId);
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Camera permission denied or unavailable on this device.";
    options.onError?.(msg);
    throw err;
  }

  const videoTrack = stream.getVideoTracks()[0] || null;
  if (videoTrack) {
    try {
      const caps = videoTrack.getCapabilities?.() as
        | (MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] })
        | undefined;
      options.onTorchSupport?.(Boolean(caps?.torch));
      if (caps?.focusMode?.includes("continuous")) {
        await videoTrack.applyConstraints({
          advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
        });
      }
    } catch {
      options.onTorchSupport?.(false);
    }
  } else {
    options.onTorchSupport?.(false);
  }

  if (navigator.mediaDevices.enumerateDevices) {
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        if (stopped) return;
        const cams = list
          .filter((d) => d.kind === "videoinput")
          .map((d, idx) => ({
            deviceId: d.deviceId,
            label: d.label || `Camera ${idx + 1}`,
          }));
        const activeId = videoTrack?.getSettings?.().deviceId;
        options.onCamerasDetected?.(cams, activeId);
      })
      .catch(() => {});
  }

  videoEl.srcObject = stream;
  videoEl.setAttribute("playsinline", "true");
  videoEl.muted = true;
  await videoEl.play();

  const nativeDetector = await createNativeQrDetector();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  let frameIndex = 0;
  let lastAttemptTs = 0;
  let inFlight = false;

  const tick = async (ts: number) => {
    if (stopped) return;
    rafId = window.requestAnimationFrame((nextTs) => {
      void tick(nextTs);
    });

    if (inFlight || ts - lastAttemptTs < 42) return;
    if (options.shouldScan && !options.shouldScan()) return;
    if (videoEl.readyState < 2 || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
      return;
    }

    lastAttemptTs = ts;
    inFlight = true;
    frameIndex += 1;

    try {
      if (nativeDetector) {
        try {
          const hits = await nativeDetector.detect(videoEl);
          const raw = hits?.[0]?.rawValue?.trim();
          if (raw) {
            options.onDecode(raw);
            return;
          }
        } catch {
          // fall back to jsQR cleanly
        }
      }

      if (ctx) {
        const vw = videoEl.videoWidth;
        const vh = videoEl.videoHeight;
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(vw, vh));
        const dw = Math.max(16, Math.round(vw * scale));
        const dh = Math.max(16, Math.round(vh * scale));

        const fullHit = decodeCanvasWithJsQr(canvas, ctx, videoEl, 0, 0, vw, vh, dw, dh);
        if (fullHit) {
          options.onDecode(fullHit);
          return;
        }

        // Every 3rd frame, scan crisp 1:1 center square ROI for small/distant QRs
        if (frameIndex % 3 === 0) {
          const side = Math.min(vw, vh, Math.round(Math.min(vw, vh) * 0.65));
          const sx = Math.max(0, Math.floor((vw - side) / 2));
          const sy = Math.max(0, Math.floor((vh - side) / 2));
          const roiHit = decodeCanvasWithJsQr(canvas, ctx, videoEl, sx, sy, side, side, side, side);
          if (roiHit) {
            options.onDecode(roiHit);
          }
        }
      }
    } finally {
      inFlight = false;
    }
  };

  rafId = window.requestAnimationFrame((ts) => {
    void tick(ts);
  });

  return {
    stop: () => {
      stopped = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore track stop error
          }
        });
        stream = null;
      }
      if (videoEl.srcObject) {
        videoEl.srcObject = null;
      }
    },
    setTorch: async (enabled: boolean) => {
      if (!videoTrack) return false;
      try {
        await videoTrack.applyConstraints({
          advanced: [{ torch: enabled } as MediaTrackConstraintSet],
        });
        return true;
      } catch {
        return false;
      }
    },
  };
}

export async function decodeQrFromFile(file: File): Promise<string | null> {
  const nativeDetector = await createNativeQrDetector();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  let source: CanvasImageSource | null = null;
  let width = 0;
  let height = 0;
  let objectUrl: string | null = null;

  try {
    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(file);
        source = bitmap;
        width = bitmap.width;
        height = bitmap.height;
      } catch {
        source = null;
      }
    }

    if (!source) {
      objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Unsupported image format"));
        el.src = objectUrl!;
      });
      source = img;
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
    }

    if (!width || !height) return null;

    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const dw = Math.max(16, Math.round(width * scale));
    const dh = Math.max(16, Math.round(height * scale));
    canvas.width = dw;
    canvas.height = dh;
    ctx.drawImage(source, 0, 0, width, height, 0, 0, dw, dh);

    if (nativeDetector) {
      try {
        const hits = await nativeDetector.detect(canvas);
        const raw = hits?.[0]?.rawValue?.trim();
        if (raw) return raw;
      } catch {
        // continue to jsQR
      }
    }

    const imgData = ctx.getImageData(0, 0, dw, dh);
    const decoded = jsQR(imgData.data, dw, dh, {
      inversionAttempts: "attemptBoth",
    });
    return decoded?.data?.trim() || null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
