export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "/api/v1";
export const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "";

export interface HighlightItem {
  title: string;
  description: string;
  icon: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface EventImage {
  id: string;
  image_url: string;
  caption?: string | null;
  image_type: string;
  display_order: number;
}

export interface EventAnnouncement {
  id: string;
  title: string;
  content: string;
  is_active: boolean;
  published_at: string;
}

export interface TicketCategory {
  id: string;
  name: string;
  slug: string;
  price: string | number;
  currency: string;
  description?: string | null;
  benefits: string[];
  total_allocated: number;
  issued_quantity: number;
  remaining_quantity: number;
  status: string;
  sales_start_at?: string | null;
  sales_end_at?: string | null;
  sort_order: number;
}

export interface PublicEvent {
  id: string;
  slug: string;
  name: string;
  subtitle?: string | null;
  description: string;
  about_content?: string | null;
  highlights: HighlightItem[];
  faqs: FaqItem[];
  event_date: string;
  start_time: string;
  end_time: string;
  venue_name: string;
  venue_address: string;
  city: string;
  google_maps_url?: string | null;
  google_maps_embed_url?: string | null;
  banner_url?: string | null;
  organizer_name: string;
  organizer_phone: string;
  organizer_whatsapp: string;
  organizer_email: string;
  total_capacity: number;
  status: string;
  terms_and_conditions?: string | null;
  cancellation_policy?: string | null;
  privacy_policy?: string | null;
  entry_instructions?: string | null;
  images: EventImage[];
  announcements: EventAnnouncement[];
  ticket_categories: TicketCategory[];
}

export interface PublicTicketVerification {
  valid: boolean;
  ticket_code: string;
  event_name: string;
  event_date: string;
  venue_name: string;
  ticket_category: string;
  status: string;
  message: string;
}

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return "/images/hero-techno-dj.jpg";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/uploads/")) return `${BACKEND_URL}${url}`;
  return url;
}

export function parsePhoneNumbers(raw?: string | null): string[] {
  if (!raw) return ["+916304442542", "+916301524134", "+916304135338"];
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 0 ? list : ["+916304442542"];
}

export function formatDisplayPhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return phone;
}

export function toTelHref(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.length === 10) return `tel:+91${digits}`;
  return `tel:+${digits}`;
}

export function buildWhatsAppBookingUrl(
  whatsappNumber: string,
  eventName: string,
  categoryName?: string,
  quantity?: number
): string {
  const first = parsePhoneNumbers(whatsappNumber)[0];
  let digits = first.replace(/[^\d]/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  const qtyText = quantity && quantity > 0 ? `${quantity} ` : "";
  const catText = categoryName ? `${categoryName} ` : "";
  const message = categoryName
    ? `Hello, I am interested in booking ${qtyText}${catText}tickets for ${eventName}. Please share the booking details.`
    : `Hello, I am interested in booking tickets for ${eventName}. Please share the booking details.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function formatCurrency(amount: string | number, currency = "INR"): string {
  const num = Number(amount);
  if (Number.isNaN(num)) return `${currency} ${amount}`;
  if (num === 0) return "Complimentary";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatTime12h(timeStr: string): string {
  const [hStr, mStr] = timeStr.split(":");
  const h = Number(hStr);
  const m = mStr || "00";
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${period}`;
}

async function getServerBackendOrigin(): Promise<string> {
  const { connection } = await import("next/server");
  await connection();
  const boundUrl = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL;
  if (boundUrl) {
    return boundUrl.replace(/\/$/, "");
  }
  return "http://localhost:8000";
}

export async function fetchActiveEvent(): Promise<PublicEvent | null> {
  try {
    const backendOrigin = await getServerBackendOrigin();
    const res = await fetch(new URL("/api/v1/public/events/active", backendOrigin), {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicEvent;
  } catch {
    return null;
  }
}

export interface PassEnquiryPayload {
  event_id?: string;
  ticket_category_id?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  preferred_category?: string | null;
  requested_quantity?: number;
  notes?: string | null;
}

export interface PassEnquiryResponse {
  id: string;
  customer_name: string;
  customer_phone: string;
  preferred_category?: string | null;
  requested_quantity: number;
  status: string;
  created_at: string;
  message: string;
}

export async function submitPassEnquiry(
  payload: PassEnquiryPayload
): Promise<{ data?: PassEnquiryResponse; error?: string }> {
  try {
    const res = await fetch(`${API_URL}/public/enquiries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const detail = Array.isArray(body?.detail)
        ? body.detail[0]?.msg
        : body?.error?.message || body?.detail;
      return {
        error: detail || "Could not submit your enquiry. Please check your name and phone number.",
      };
    }
    return { data: body as PassEnquiryResponse };
  } catch {
    return { error: "Unable to reach the concierge desk right now. Please call us directly." };
  }
}

export async function verifyPublicTicket(
  ticketId: string
): Promise<{ data?: PublicTicketVerification; error?: string }> {
  const cleaned = ticketId.trim().toUpperCase();
  if (!cleaned) return { error: "Please enter a valid Ticket ID." };
  try {
    const res = await fetch(
      `${API_URL}/public/tickets/verify/${encodeURIComponent(cleaned)}`,
      { cache: "no-store" }
    );
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return {
        error:
          body?.error?.message ||
          "Ticket ID not found. Please verify the code printed on your pass.",
      };
    }
    return { data: (await res.json()) as PublicTicketVerification };
  } catch {
    return { error: "Unable to reach verification service. Please try again." };
  }
}
