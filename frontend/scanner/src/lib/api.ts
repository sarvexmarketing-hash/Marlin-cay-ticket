export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "/api/v1";

export interface StaffUser {
  id: string;
  email: string;
  full_name: string;
  role_name: string;
  role_display_name: string;
  permissions: string[];
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  user: StaffUser;
}

export interface ScannerEvent {
  id: string;
  name: string;
  event_date: string;
  venue_name: string;
  status: string;
}

export interface ScanResponse {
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
  booking_total_tickets?: number;
  booking_checked_in_count?: number;
  booking_items?: { category_name: string; quantity: number }[];
}

export interface CheckInLog {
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

export interface LiveStats {
  total_tickets_issued: number;
  total_checked_in: number;
  total_remaining: number;
  entry_percentage: number;
  latest_check_ins: CheckInLog[];
}

const ACCESS_KEY = "mcy_scanner_access";
const REFRESH_KEY = "mcy_scanner_refresh";
const USER_KEY = "mcy_scanner_user";

const ADMIN_ACCESS_KEY = "mcy_admin_access_token";
const ADMIN_REFRESH_KEY = "mcy_admin_refresh_token";
const ADMIN_USER_KEY = "mcy_admin_user";

export class ScannerAuthError extends Error {
  constructor(message = "Session expired. Please sign in again.") {
    super(message);
    this.name = "ScannerAuthError";
  }
}

export function getScannerAuth() {
  if (typeof window === "undefined") {
    return { accessToken: null, refreshToken: null, user: null };
  }
  let accessToken = localStorage.getItem(ACCESS_KEY);
  let refreshToken = localStorage.getItem(REFRESH_KEY);
  let raw = localStorage.getItem(USER_KEY);
  let user: StaffUser | null = null;
  try {
    user = raw ? (JSON.parse(raw) as StaffUser) : null;
  } catch {
    user = null;
  }

  // Fallback to same-origin Admin session if scanner session is missing and user has scanner permissions
  if (!accessToken || !user) {
    const adminAccess = localStorage.getItem(ADMIN_ACCESS_KEY);
    const adminRefresh = localStorage.getItem(ADMIN_REFRESH_KEY);
    const adminRawUser = localStorage.getItem(ADMIN_USER_KEY);
    if (adminAccess && adminRawUser) {
      try {
        const parsed = JSON.parse(adminRawUser) as StaffUser;
        const canScan =
          parsed.role_name === "super_admin" ||
          (Array.isArray(parsed.permissions) && parsed.permissions.includes("scanner:scan"));
        if (canScan) {
          accessToken = adminAccess;
          refreshToken = adminRefresh;
          user = parsed;
          localStorage.setItem(ACCESS_KEY, adminAccess);
          if (adminRefresh) localStorage.setItem(REFRESH_KEY, adminRefresh);
          localStorage.setItem(USER_KEY, adminRawUser);
        }
      } catch {
        // ignore malformed admin storage
      }
    }
  }

  return { accessToken, refreshToken, user };
}

export function saveScannerAuth(data: TokenResponse) {
  localStorage.setItem(ACCESS_KEY, data.access_token);
  localStorage.setItem(REFRESH_KEY, data.refresh_token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
}

export function clearScannerAuth() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshTokenFlow(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  const { refreshToken } = getScannerAuth();
  if (!refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        clearScannerAuth();
        return null;
      }
      const data = (await res.json()) as TokenResponse;
      saveScannerAuth(data);
      return data.access_token;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function scannerFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const { accessToken } = getScannerAuth();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  let res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (res.status === 401) {
    const newTok = await refreshTokenFlow();
    if (newTok) {
      headers.set("Authorization", `Bearer ${newTok}`);
      res = await fetch(`${API_URL}${path}`, { ...options, headers });
    }
  }

  if (res.status === 401) {
    clearScannerAuth();
    throw new ScannerAuthError("Session expired. Please sign in again.");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message || body?.detail || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}
