"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileArchive,
  IndianRupee,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Undo2,
  X,
  XCircle,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { useAuth } from "@/components/AuthProvider";
import {
  apiFetch,
  downloadProtectedFile,
  fetchProtectedImageUrl,
  formatCurrency,
} from "@/lib/api";

interface TicketCategory {
  id: string;
  name: string;
  price: string;
  remaining_quantity: number;
  status: string;
}

interface EventOption {
  id: string;
  name: string;
  status: string;
  ticket_categories: TicketCategory[];
}

interface BookingItem {
  id: string;
  category_id: string;
  category_name?: string | null;
  quantity: number;
  unit_price: string;
  total_price: string;
}

interface TicketItem {
  id: string;
  ticket_code: string;
  category_name?: string | null;
  attendee_name?: string | null;
  status: string;
  issued_at: string;
  checked_in_at?: string | null;
  reissue_count: number;
}

interface PaymentItem {
  id: string;
  amount: string;
  payment_method: string;
  payment_type: string;
  reference_number?: string | null;
  paid_at: string;
}

interface BookingSummary {
  id: string;
  booking_reference: string;
  event_id: string;
  event_name?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  customer_city?: string | null;
  status: string;
  payment_status: string;
  payment_method: string;
  subtotal_amount: string;
  discount_amount: string;
  final_amount: string;
  paid_amount: string;
  is_complimentary: boolean;
  notes?: string | null;
  created_at: string;
  items: BookingItem[];
}

interface BookingDetail extends BookingSummary {
  tickets: TicketItem[];
  payments: PaymentItem[];
}

interface BookingNotification {
  id: string;
  channel: string;
  recipient: string;
  status: string;
  error_message?: string | null;
  provider_message_id?: string | null;
  created_at: string;
}

export default function ManualBookingsPage() {
  const { hasPermission } = useAuth();
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [events, setEvents] = useState<EventOption[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [linkedEnquiryId, setLinkedEnquiryId] = useState<string | null>(null);

  // Modals
  const [mounted, setMounted] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [detail, setDetail] = useState<BookingDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loadingQrId, setLoadingQrId] = useState<string | null>(null);
  const [bookingLogs, setBookingLogs] = useState<BookingNotification[]>([]);
  const [detailFeedback, setDetailFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [qrPreview, setQrPreview] = useState<{ code: string; url: string } | null>(null);
  const [paymentModal, setPaymentModal] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [cancelModal, setCancelModal] = useState(false);
  const [refundModal, setRefundModal] = useState(false);
  const [sendEmailAfter, setSendEmailAfter] = useState(true);
  const [sendWhatsappAfter, setSendWhatsappAfter] = useState(false);
  const [deliveryModal, setDeliveryModal] = useState<"whatsapp" | "email" | null>(null);
  const [deliveryForm, setDeliveryForm] = useState({
    recipient: "",
    custom_note: "",
    ticket_id: "",
    email_type: "ticket_delivery",
  });
  const [editForm, setEditForm] = useState({
    customer_name: "",
    customer_phone: "",
    customer_email: "",
    customer_city: "",
    notes: "",
  });

  // Create Booking Form
  const [form, setForm] = useState({
    event_id: "",
    customer_name: "",
    customer_phone: "",
    customer_email: "",
    customer_city: "",
    category_id: "",
    quantity: 1,
    discount_amount: "0",
    payment_method: "upi",
    payment_status: "paid",
    paid_amount: "",
    payment_reference: "",
    is_complimentary: false,
    confirm_immediately: true,
    notes: "",
    attendee_names_raw: "",
  });

  const [payForm, setPayForm] = useState({
    amount: "",
    payment_method: "upi",
    reference_number: "",
    notes: "",
  });
  const [cancelReason, setCancelReason] = useState("");
  const [refundForm, setRefundForm] = useState({
    refund_amount: "",
    payment_method: "bank_transfer",
    reference_number: "",
    reason: "",
    invalidate_tickets: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      const [bData, eData] = await Promise.all([
        apiFetch<BookingSummary[]>(`/bookings?${params.toString()}`),
        apiFetch<EventOption[]>("/events"),
      ]);
      setBookings(bData);
      setEvents(eData);
      if (eData.length > 0 && !form.event_id) {
        const firstEv = eData[0];
        const firstCat = firstEv.ticket_categories[0];
        setForm((prev) => ({
          ...prev,
          event_id: prev.event_id || firstEv.id,
          category_id: prev.category_id || firstCat?.id || "",
        }));
      }
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Failed to load bookings" });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, form.event_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("new") === "1") {
        setShowCreateModal(true);
      }
      const enquiryId = params.get("enquiryId");
      if (enquiryId) {
        setLinkedEnquiryId(enquiryId);
        const utr = params.get("utr") || "";
        setForm((prev) => ({
          ...prev,
          customer_name: params.get("name") || prev.customer_name,
          customer_phone: params.get("phone") || prev.customer_phone,
          customer_email: params.get("email") || prev.customer_email,
          category_id: params.get("categoryId") || prev.category_id,
          quantity: Math.max(1, Number(params.get("qty") || prev.quantity || 1)),
          payment_method: utr ? "upi" : prev.payment_method,
          payment_status: "paid",
          payment_reference: utr || prev.payment_reference,
          notes: params.get("notes") || prev.notes,
        }));
      }
    }
  }, []);

  const openEditCustomer = () => {
    if (!detail) return;
    setEditForm({
      customer_name: detail.customer_name,
      customer_phone: detail.customer_phone,
      customer_email: detail.customer_email || "",
      customer_city: detail.customer_city || "",
      notes: detail.notes || "",
    });
    setEditModal(true);
  };

  const upsertBookingInList = useCallback((b: BookingDetail) => {
    setBookings((prev) => {
      const idx = prev.findIndex((x) => x.id === b.id);
      if (idx === -1) return [b, ...prev];
      const next = [...prev];
      next[idx] = b;
      return next;
    });
  }, []);

  const handleUpdateCustomer = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setActionBusy("edit");
    try {
      const updated = await apiFetch<BookingDetail>(`/bookings/${detail.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          customer_name: editForm.customer_name,
          customer_phone: editForm.customer_phone,
          customer_email: editForm.customer_email || null,
          customer_city: editForm.customer_city || null,
          notes: editForm.notes || null,
        }),
      });
      setDetail(updated);
      upsertBookingInList(updated);
      setEditModal(false);
      setFeedback({ type: "ok", msg: "Customer information updated." });
      void loadData();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Update failed" });
    } finally {
      setActionBusy(null);
    }
  };

  const loadBookingLogs = useCallback(async (bookingId: string) => {
    try {
      const logs = await apiFetch<BookingNotification[]>(`/notifications?booking_id=${bookingId}`);
      setBookingLogs(logs);
    } catch {
      setBookingLogs([]);
    }
  }, []);

  const openDetail = async (id: string, summary?: BookingSummary) => {
    setDetailFeedback(null);
    setDetailLoading(true);
    if (summary) {
      setDetail({
        ...summary,
        tickets: [],
        payments: [],
      });
    }
    try {
      const [d] = await Promise.all([
        apiFetch<BookingDetail>(`/bookings/${id}`),
        loadBookingLogs(id),
      ]);
      setDetail(d);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to load booking";
      setFeedback({ type: "err", msg });
      setDetailFeedback({ type: "err", msg });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleViewQr = async (ticket: TicketItem) => {
    setLoadingQrId(ticket.id);
    setDetailFeedback(null);
    try {
      const url = await fetchProtectedImageUrl(`/tickets/${ticket.id}/qr`);
      setQrPreview((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { code: ticket.ticket_code, url };
      });
    } catch (err) {
      setDetailFeedback({
        type: "err",
        msg: err instanceof Error ? err.message : "Unable to load QR image",
      });
    } finally {
      setLoadingQrId(null);
    }
  };

  const selectedEvent = events.find((e) => e.id === form.event_id);
  const selectedCat = selectedEvent?.ticket_categories.find((c) => c.id === form.category_id);
  const calcSubtotal = selectedCat ? Number(selectedCat.price) * form.quantity : 0;
  const calcDiscount = form.is_complimentary ? calcSubtotal : Math.min(calcSubtotal, Number(form.discount_amount || 0));
  const calcFinal = form.is_complimentary ? 0 : Math.max(0, calcSubtotal - calcDiscount);

  const handleCreateBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingCreate) return;
    setSubmittingCreate(true);
    try {
      const attendeeNames = form.attendee_names_raw
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await apiFetch<BookingDetail>("/bookings", {
        method: "POST",
        body: JSON.stringify({
          event_id: form.event_id,
          customer_name: form.customer_name,
          customer_phone: form.customer_phone,
          customer_email: form.customer_email || null,
          customer_city: form.customer_city || null,
          items: [{ category_id: form.category_id, quantity: Number(form.quantity) }],
          discount_amount: form.discount_amount || "0",
          payment_method: form.payment_method,
          payment_status: form.is_complimentary ? "complimentary" : form.payment_status,
          paid_amount:
            form.payment_status === "partially_paid" && form.paid_amount
              ? form.paid_amount
              : null,
          payment_reference: form.payment_reference || null,
          is_complimentary: form.is_complimentary,
          confirm_immediately: form.confirm_immediately,
          notes: form.notes || null,
          attendee_names: attendeeNames.length > 0 ? attendeeNames : null,
        }),
      });

      const baseMsg = `Booking ${created.booking_reference} created with ${created.tickets.length} individual QR pass(es).`;
      setShowCreateModal(false);
      setBookingLogs([]);
      setDetail(created);
      upsertBookingInList(created);
      setDetailFeedback({ type: "ok", msg: baseMsg });
      setFeedback({ type: "ok", msg: baseMsg });

      const pendingEnquiryId = linkedEnquiryId;
      if (pendingEnquiryId) setLinkedEnquiryId(null);

      // Run follow-ups in background so the created passes appear instantly
      void (async () => {
        const extraNotes: string[] = [baseMsg];
        if (pendingEnquiryId) {
          await apiFetch(`/enquiries/${pendingEnquiryId}`, {
            method: "PATCH",
            body: JSON.stringify({
              status: "converted",
              staff_notes: `Converted to booking ${created.booking_reference}`,
            }),
          }).catch(() => {});
        }
        if (created.tickets.length > 0 && sendEmailAfter && created.customer_email) {
          const emLog = await apiFetch<BookingNotification>("/notifications/email", {
            method: "POST",
            body: JSON.stringify({
              booking_id: created.id,
              email_type: "booking_confirmation",
              idempotency_key: `booking-confirm/${created.id}`,
            }),
          }).catch(() => null);
          if (emLog) {
            extraNotes.push(`Email: ${emLog.status}${emLog.error_message ? ` (${emLog.error_message})` : ""}`);
          }
        }
        if (created.tickets.length > 0 && sendWhatsappAfter) {
          const waLog = await apiFetch<BookingNotification>("/notifications/whatsapp", {
            method: "POST",
            body: JSON.stringify({ booking_id: created.id, message_type: "ticket_delivery" }),
          }).catch(() => null);
          if (waLog) {
            extraNotes.push(`WhatsApp: ${waLog.status}${waLog.error_message ? ` (${waLog.error_message})` : ""}`);
          }
        }
        if (extraNotes.length > 1) {
          setDetailFeedback({ type: "ok", msg: extraNotes.join(" • ") });
          await loadBookingLogs(created.id);
        }
        void loadData();
      })();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Booking creation failed" });
    } finally {
      setSubmittingCreate(false);
    }
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setActionBusy("payment");
    try {
      const updated = await apiFetch<BookingDetail>(`/bookings/${detail.id}/payments`, {
        method: "POST",
        body: JSON.stringify(payForm),
      });
      setDetail(updated);
      upsertBookingInList(updated);
      setPaymentModal(false);
      setPayForm({ amount: "", payment_method: "upi", reference_number: "", notes: "" });
      setFeedback({ type: "ok", msg: "Payment recorded." });
      void loadData();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Payment failed" });
    } finally {
      setActionBusy(null);
    }
  };

  const handleConfirmPending = async () => {
    if (!detail) return;
    setActionBusy("confirm");
    try {
      const updated = await apiFetch<BookingDetail>(`/bookings/${detail.id}/confirm`, {
        method: "POST",
      });
      setDetail(updated);
      upsertBookingInList(updated);
      setFeedback({
        type: "ok",
        msg: `Booking confirmed and ${updated.tickets.length} QR tickets issued.`,
      });
      void loadData();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Confirmation failed" });
    } finally {
      setActionBusy(null);
    }
  };

  const handleCancelBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setActionBusy("cancel");
    try {
      const updated = await apiFetch<BookingDetail>(`/bookings/${detail.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: cancelReason }),
      });
      setDetail(updated);
      upsertBookingInList(updated);
      setCancelModal(false);
      setCancelReason("");
      setFeedback({ type: "ok", msg: "Booking cancelled and unused tickets invalidated." });
      void loadData();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Cancellation failed" });
    } finally {
      setActionBusy(null);
    }
  };

  const handleRefundBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setActionBusy("refund");
    try {
      const updated = await apiFetch<BookingDetail>(`/bookings/${detail.id}/refund`, {
        method: "POST",
        body: JSON.stringify({
          refund_amount: refundForm.refund_amount || null,
          payment_method: refundForm.payment_method,
          reference_number: refundForm.reference_number || null,
          invalidate_tickets: refundForm.invalidate_tickets,
          reason: refundForm.reason || null,
        }),
      });
      setDetail(updated);
      upsertBookingInList(updated);
      setRefundModal(false);
      setFeedback({ type: "ok", msg: "Refund processed." });
      void loadData();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Refund failed" });
    } finally {
      setActionBusy(null);
    }
  };

  const handleSendWhatsApp = async (
    bookingId: string,
    ticketId?: string,
    recipientPhone?: string,
    customNote?: string
  ) => {
    setActionBusy("whatsapp");
    try {
      const log = await apiFetch<{ status: string; error_message?: string }>(
        "/notifications/whatsapp",
        {
          method: "POST",
          body: JSON.stringify({
            booking_id: bookingId,
            ticket_id: ticketId || null,
            message_type: "ticket_delivery",
            recipient_phone: recipientPhone || null,
            custom_note: customNote || null,
          }),
        }
      );
      void loadBookingLogs(bookingId);
      if (log.status === "failed") {
        const msg = `WhatsApp Cloud API failed: ${log.error_message || "Check provider config"}. Use "Download PDF & Open WhatsApp" below to send manually.`;
        setFeedback({ type: "err", msg });
        setDetailFeedback({ type: "err", msg });
      } else {
        const msg = `WhatsApp notification status: ${log.status}`;
        setFeedback({ type: "ok", msg });
        setDetailFeedback({ type: "ok", msg });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "WhatsApp request failed";
      setFeedback({ type: "err", msg });
      setDetailFeedback({ type: "err", msg });
    } finally {
      setActionBusy(null);
    }
  };

  const handleSendEmail = async (
    bookingId: string,
    ticketId?: string,
    recipientEmail?: string,
    customNote?: string,
    emailType: string = "ticket_delivery"
  ) => {
    setActionBusy("email");
    try {
      const log = await apiFetch<{ status: string; error_message?: string; recipient?: string }>(
        "/notifications/email",
        {
          method: "POST",
          body: JSON.stringify({
            booking_id: bookingId,
            ticket_id: ticketId || null,
            email_type: emailType,
            recipient_email: recipientEmail || null,
            include_combined_pdf: emailType !== "cancellation",
            custom_note: customNote || null,
          }),
        }
      );
      void loadBookingLogs(bookingId);
      if (log.status === "failed") {
        const msg = `Direct email failed: ${log.error_message || "Verify marlincay.online in Resend"} — or click "Download PDF & Open Mail" to send from your Mail app.`;
        setFeedback({ type: "err", msg });
        setDetailFeedback({ type: "err", msg });
      } else {
        const msg = `Email (${emailType.replace("_", " ")}) sent to ${log.recipient || recipientEmail || "customer"} (${log.status}).`;
        setFeedback({ type: "ok", msg });
        setDetailFeedback({ type: "ok", msg });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Email request failed";
      setFeedback({ type: "err", msg });
      setDetailFeedback({ type: "err", msg });
    } finally {
      setActionBusy(null);
    }
  };

  const handleDeleteTicket = async (t: TicketItem) => {
    if (!detail) return;
    const confirmed = window.confirm(
      `Delete ticket ${t.ticket_code}? Its QR code will stop working immediately and unused inventory will be restored.`
    );
    if (!confirmed) return;
    setActionBusy(`delete-ticket-${t.id}`);
    try {
      const res = await apiFetch<{ deleted: boolean; booking_deleted?: boolean }>(
        `/tickets/${t.id}`,
        { method: "DELETE" }
      );
      if (res.booking_deleted) {
        setBookings((prev) => prev.filter((b) => b.id !== detail.id));
        setDetail(null);
        setFeedback({
          type: "ok",
          msg: `Deleted ticket ${t.ticket_code} and closed empty booking ${detail.booking_reference}.`,
        });
      } else {
        await openDetail(detail.id);
        setFeedback({ type: "ok", msg: `Deleted ticket ${t.ticket_code}.` });
        setDetailFeedback({ type: "ok", msg: `Deleted ticket ${t.ticket_code}.` });
      }
      void loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete ticket";
      setFeedback({ type: "err", msg });
      setDetailFeedback({ type: "err", msg });
    } finally {
      setActionBusy(null);
    }
  };

  const handleDeleteBooking = async (b: Pick<BookingSummary, "id" | "booking_reference">) => {
    const confirmed = window.confirm(
      `Delete booking ${b.booking_reference} and all of its QR tickets? All QR passes will become invalid immediately and inventory will be restored.`
    );
    if (!confirmed) return;
    setActionBusy(`delete-booking-${b.id}`);
    try {
      await apiFetch(`/bookings/${b.id}`, { method: "DELETE" });
      setBookings((prev) => prev.filter((item) => item.id !== b.id));
      if (detail?.id === b.id) {
        setDetail(null);
      }
      setFeedback({
        type: "ok",
        msg: `Booking ${b.booking_reference} and its tickets have been deleted.`,
      });
      void loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete booking";
      setFeedback({ type: "err", msg });
      setDetailFeedback({ type: "err", msg });
    } finally {
      setActionBusy(null);
    }
  };

  const openWhatsAppWebWithPdf = async (b: BookingDetail) => {
    try {
      await downloadProtectedFile(`/bookings/${b.id}/pdf`, `${b.booking_reference}_tickets.pdf`);
    } catch {
      // still open WhatsApp chat even if PDF download failed
    }
    const digits = b.customer_phone.replace(/[^\d]/g, "");
    const waDigits = digits.length === 10 ? `91${digits}` : digits;
    const codes = b.tickets.map((t) => t.ticket_code).join(", ");
    const text = `Hello ${b.customer_name},\n\nYour booking for ${b.event_name || "our event"} is confirmed!\nBooking Ref: ${b.booking_reference}\nTickets (${b.tickets.length}): ${codes}\n\nYour official QR ticket PDF is attached.`;
    window.open(`https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const buildMailtoLink = (b: BookingDetail) => {
    const codes = b.tickets.map((t) => t.ticket_code).join(", ");
    const subject = `Your Official Passes for ${b.event_name || "Marlin Cay"} — Ref ${b.booking_reference}`;
    const body = `Hello ${b.customer_name},\n\nYour booking is confirmed!\nBooking Reference: ${b.booking_reference}\nTickets (${b.tickets.length}): ${codes}\n\nPlease find your official QR ticket PDF attached.\n`;
    return `mailto:${b.customer_email || ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const openMailAppWithPdf = async (b: BookingDetail) => {
    try {
      await downloadProtectedFile(`/bookings/${b.id}/pdf`, `${b.booking_reference}_tickets.pdf`);
    } catch {
      // still open Mail app even if PDF download failed
    }
    window.location.href = buildMailtoLink(b);
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Manual Bookings &amp; Tickets
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Create confirmed concierge bookings, generate individual QR passes, and manage payments.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => downloadProtectedFile("/reports/export/bookings", "bookings_report.csv")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/5"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            {hasPermission("bookings:write") && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-brand-500/90"
              >
                <Plus className="h-4 w-4" /> Create Manual Booking
              </button>
            )}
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

        {/* Filter Bar */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Booking Ref, customer name, phone, or email..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-sm dark:border-white/10 dark:bg-[#121620] dark:text-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#121620] dark:text-white"
          >
            <option value="">All Statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="pending">Pending</option>
            <option value="cancelled">Cancelled</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>

        {/* Bookings Table */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121620]">
          {loading ? (
            <div className="h-40 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
          ) : bookings.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No bookings found. Click &ldquo;Create Manual Booking&rdquo; to issue tickets.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-white/10 dark:text-slate-400">
                    <th className="py-3 pr-4">Reference</th>
                    <th className="py-3 pr-4">Customer</th>
                    <th className="py-3 pr-4">Passes</th>
                    <th className="py-3 pr-4">Amount</th>
                    <th className="py-3 pr-4">Payment</th>
                    <th className="py-3 pr-4">Booking Status</th>
                    <th className="py-3 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                  {bookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                      <td className="py-3.5 pr-4 font-mono text-xs font-bold text-brand-600 dark:text-brand-500">
                        {b.booking_reference}
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {b.customer_name}
                        </p>
                        <p className="text-xs text-slate-500">{b.customer_phone}</p>
                        {b.customer_email && (
                          <p className="text-[11px] text-sky-500 dark:text-sky-400">
                            {b.customer_email}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4">
                        {b.items.map((i) => `${i.category_name || "Pass"} ×${i.quantity}`).join(", ")}
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold">
                          {b.is_complimentary ? "Complimentary" : formatCurrency(b.final_amount)}
                        </p>
                        {!b.is_complimentary && (
                          <p className="text-xs text-slate-500">
                            Paid: {formatCurrency(b.paid_amount)}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-xs capitalize">
                          {b.payment_status.replace("_", " ")} ({b.payment_method})
                        </span>
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            b.status === "confirmed"
                              ? "bg-emerald-500/15 text-emerald-500"
                              : b.status === "pending"
                              ? "bg-amber-500/15 text-amber-500"
                              : "bg-rose-500/15 text-rose-500"
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {b.status === "confirmed" &&
                            b.customer_email &&
                            hasPermission("notifications:send") && (
                              <button
                                type="button"
                                disabled={actionBusy === "email"}
                                onClick={() =>
                                  void handleSendEmail(
                                    b.id,
                                    undefined,
                                    b.customer_email || undefined,
                                    undefined,
                                    "ticket_delivery"
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-400 hover:bg-sky-500/20 disabled:opacity-50"
                                title={`Send Tickets PDF to ${b.customer_email}`}
                              >
                                <Mail className="h-3.5 w-3.5" />
                                Email
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => openDetail(b.id, b)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/5"
                          >
                            View &amp; Tickets
                          </button>
                          {hasPermission("bookings:cancel") && (
                            <button
                              type="button"
                              disabled={actionBusy === `delete-booking-${b.id}`}
                              onClick={() => void handleDeleteBooking(b)}
                              className="rounded-lg border border-rose-500/30 p-1.5 text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
                              title="Delete Booking & Tickets"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create Manual Booking Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-white p-6 dark:bg-[#121620]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">New Manual Booking</h3>
              <button type="button" onClick={() => setShowCreateModal(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateBooking} className="mt-4 grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-500">Event</label>
                <select
                  value={form.event_id}
                  onChange={(e) => {
                    const ev = events.find((x) => x.id === e.target.value);
                    setForm({
                      ...form,
                      event_id: e.target.value,
                      category_id: ev?.ticket_categories[0]?.id || "",
                    });
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name}
                    </option>
                  ))}
                </select>
              </div>

              <input
                required
                placeholder="Customer Full Name *"
                value={form.customer_name}
                onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                required
                placeholder="Mobile Number (+91...) *"
                value={form.customer_phone}
                onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                type="email"
                placeholder="Email Address (optional)"
                value={form.customer_email}
                onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                placeholder="City (optional)"
                value={form.customer_city}
                onChange={(e) => setForm({ ...form, customer_city: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Ticket Category
                </label>
                <select
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                >
                  {selectedEvent?.ticket_categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {formatCurrency(c.price)} ({c.remaining_quantity} left)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Quantity (1 QR per ticket)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Payment Method
                </label>
                <select
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Payment Status
                </label>
                <select
                  value={form.is_complimentary ? "complimentary" : form.payment_status}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm({
                      ...form,
                      is_complimentary: val === "complimentary",
                      payment_status: val,
                    });
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                >
                  <option value="paid">Paid</option>
                  <option value="partially_paid">Partially Paid</option>
                  <option value="pending">Pending</option>
                  <option value="complimentary">Complimentary</option>
                </select>
              </div>

              {!form.is_complimentary && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Discount (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.discount_amount}
                      onChange={(e) => setForm({ ...form, discount_amount: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                    />
                  </div>
                  {form.payment_status === "partially_paid" ? (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        Partial Paid Amount *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={form.paid_amount}
                        onChange={(e) => setForm({ ...form, paid_amount: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        UTR Number (optional)
                      </label>
                      <input
                        placeholder="Enter UTR / UPI Ref number"
                        value={form.payment_reference}
                        onChange={(e) => setForm({ ...form, payment_reference: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm dark:border-white/10 dark:bg-[#090B10]"
                      />
                    </div>
                  )}
                </>
              )}

              <textarea
                rows={2}
                placeholder="Individual Attendee Names (optional, one per line)"
                value={form.attendee_names_raw}
                onChange={(e) => setForm({ ...form, attendee_names_raw: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />

              <textarea
                rows={2}
                placeholder="Booking notes..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />

              <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={form.confirm_immediately}
                  onChange={(e) => setForm({ ...form, confirm_immediately: e.target.checked })}
                />
                Confirm booking immediately and generate {form.quantity} individual QR ticket(s)
              </label>

              {form.confirm_immediately && (
                <div className="sm:col-span-2 grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-[#090B10] sm:grid-cols-2">
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={sendWhatsappAfter}
                      onChange={(e) => setSendWhatsappAfter(e.target.checked)}
                    />
                    Send via WhatsApp API immediately
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      disabled={!form.customer_email}
                      checked={sendEmailAfter && Boolean(form.customer_email)}
                      onChange={(e) => setSendEmailAfter(e.target.checked)}
                    />
                    Send PDF via Email immediately
                  </label>
                </div>
              )}

              <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-brand-500/30 bg-brand-500/10 px-4 py-3 text-sm">
                <span>Final Booking Total</span>
                <span className="text-lg font-bold text-brand-500">
                  {form.is_complimentary ? "Complimentary (₹0)" : formatCurrency(calcFinal)}
                </span>
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm dark:border-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-2 text-sm font-semibold text-slate-950 disabled:opacity-60"
                >
                  {submittingCreate && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  {submittingCreate ? "Creating Passes..." : "Create Booking"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Booking Detail Drawer / Modal */}
      {mounted && detail && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setDetail(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/10 bg-white p-6 text-slate-900 shadow-2xl dark:bg-[#121620] dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-white/10">
              <div>
                <div className="flex items-center gap-3">
                  <h3 className="font-mono text-xl font-bold text-brand-500">
                    {detail.booking_reference}
                  </h3>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold capitalize text-emerald-500">
                    {detail.status}
                  </span>
                  <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-xs capitalize">
                    {detail.payment_status.replace("_", " ")}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {detail.customer_name} • {detail.customer_phone}
                  {detail.customer_email ? ` • ${detail.customer_email}` : ""}
                </p>
              </div>
              <button type="button" onClick={() => setDetail(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailFeedback && (
              <div
                className={`mt-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
                  detailFeedback.type === "ok"
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-500"
                    : "border-rose-500/35 bg-rose-500/10 text-rose-400"
                }`}
              >
                <span>{detailFeedback.msg}</span>
                <button type="button" onClick={() => setDetailFeedback(null)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Prominent Post-Generation Delivery Card */}
            {detail.tickets.length > 0 && hasPermission("notifications:send") && (
              <div className="mt-4 rounded-2xl border border-brand-500/30 bg-brand-500/5 p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-brand-500">
                      Send Generated Passes ({detail.tickets.length} QR Ticket{detail.tickets.length > 1 ? "s" : ""})
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Dispatch via configured WhatsApp Cloud API / Email SMTP, or download PDF and open WhatsApp / Mail directly.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openWhatsAppWebWithPdf(detail)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Download PDF &amp; Open WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeliveryForm({
                          recipient: detail.customer_phone,
                          custom_note: "",
                          ticket_id: "",
                          email_type: "ticket_delivery",
                        });
                        setDeliveryModal("whatsapp");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-500"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp API
                    </button>
                    {detail.customer_email ? (
                      <>
                        <button
                          type="button"
                          disabled={actionBusy === "email"}
                          onClick={() => handleSendEmail(detail.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          {actionBusy === "email"
                            ? "Sending Email..."
                            : `Send PDF to ${detail.customer_email}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => openMailAppWithPdf(detail)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-white/15"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Download PDF &amp; Open Mail
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setDeliveryForm({
                          recipient: detail.customer_email || "",
                          custom_note: "",
                          ticket_id: "",
                          email_type:
                            detail.status === "cancelled" ? "cancellation" : "ticket_delivery",
                        });
                        setDeliveryModal("email");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-400"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      {detail.customer_email ? "Email (Custom)" : "Enter Email & Send PDF"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Action Toolbar */}
            <div className="mt-4 flex flex-wrap gap-2">
              {hasPermission("bookings:write") && (
                <button
                  type="button"
                  onClick={openEditCustomer}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold dark:border-white/10"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit Customer
                </button>
              )}
              {detail.status === "pending" && hasPermission("bookings:confirm") && (
                <button
                  type="button"
                  disabled={actionBusy === "confirm"}
                  onClick={handleConfirmPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />{" "}
                  {actionBusy === "confirm" ? "Confirming..." : "Confirm & Issue QR Tickets"}
                </button>
              )}
              {detail.tickets.length > 0 && hasPermission("tickets:download") && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      downloadProtectedFile(
                        `/bookings/${detail.id}/pdf`,
                        `${detail.booking_reference}_tickets.pdf`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-3.5 py-2 text-xs font-semibold text-slate-950"
                  >
                    <Download className="h-3.5 w-3.5" /> Combined PDF
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadProtectedFile(
                        `/bookings/${detail.id}/zip`,
                        `${detail.booking_reference}_passes.zip`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold dark:border-white/10"
                  >
                    <FileArchive className="h-3.5 w-3.5" /> Download ZIP
                  </button>
                </>
              )}
              {hasPermission("notifications:send") && detail.tickets.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={actionBusy === "whatsapp"}
                    onClick={() => handleSendWhatsApp(detail.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-500 disabled:opacity-60"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />{" "}
                    {actionBusy === "whatsapp" ? "Sending..." : "Send WhatsApp"}
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy === "email"}
                    onClick={() => {
                      if (detail.customer_email) {
                        void handleSendEmail(detail.id);
                      } else {
                        setDeliveryForm({
                          recipient: "",
                          custom_note: "",
                          ticket_id: "",
                          email_type:
                            detail.status === "cancelled" ? "cancellation" : "ticket_delivery",
                        });
                        setDeliveryModal("email");
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-400 disabled:opacity-60"
                  >
                    <Mail className="h-3.5 w-3.5" />{" "}
                    {actionBusy === "email"
                      ? "Sending..."
                      : detail.customer_email
                      ? "Send Email"
                      : "Send Email (Add Address)"}
                  </button>
                </>
              )}
              {!detail.is_complimentary &&
                detail.status !== "cancelled" &&
                detail.status !== "refunded" &&
                hasPermission("payments:write") && (
                  <button
                    type="button"
                    onClick={() => setPaymentModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold dark:border-white/10"
                  >
                    <IndianRupee className="h-3.5 w-3.5" /> Record Payment
                  </button>
                )}
              {detail.status !== "cancelled" &&
                detail.status !== "refunded" &&
                hasPermission("bookings:cancel") && (
                  <button
                    type="button"
                    onClick={() => setCancelModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 px-3.5 py-2 text-xs font-semibold text-rose-400"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Cancel
                  </button>
                )}
              {detail.status !== "refunded" && hasPermission("bookings:refund") && (
                <button
                  type="button"
                  onClick={() => {
                    setRefundForm({ ...refundForm, refund_amount: detail.paid_amount });
                    setRefundModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 px-3.5 py-2 text-xs font-semibold text-amber-400"
                >
                  <Undo2 className="h-3.5 w-3.5" /> Refund
                </button>
              )}
              {hasPermission("bookings:cancel") && (
                <button
                  type="button"
                  disabled={actionBusy === `delete-booking-${detail.id}`}
                  onClick={() => void handleDeleteBooking(detail)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {actionBusy === `delete-booking-${detail.id}` ? "Deleting..." : "Delete Tickets"}
                </button>
              )}
            </div>

            {/* Financials Summary */}
            <div className="mt-5 grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                <p className="text-xs text-slate-500">Final Amount</p>
                <p className="mt-1 text-base font-bold">
                  {detail.is_complimentary ? "Complimentary" : formatCurrency(detail.final_amount)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                <p className="text-xs text-slate-500">Paid Amount</p>
                <p className="mt-1 text-base font-bold text-emerald-500">
                  {formatCurrency(detail.paid_amount)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                <p className="text-xs text-slate-500">Balance Due</p>
                <p className="mt-1 text-base font-bold text-amber-500">
                  {formatCurrency(
                    Math.max(0, Number(detail.final_amount) - Number(detail.paid_amount))
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                <p className="text-xs text-slate-500">QR Tickets Issued</p>
                <p className="mt-1 text-base font-bold">{detail.tickets.length}</p>
              </div>
            </div>

            {/* Individual Tickets Table */}
            <div className="mt-6">
              <h4 className="text-sm font-bold">Individual QR Tickets</h4>
              {detailLoading ? (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 p-6 text-xs text-slate-500 dark:border-white/10">
                  <RefreshCw className="h-4 w-4 animate-spin text-brand-500" />
                  Loading generated QR tickets...
                </div>
              ) : detail.tickets.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  Tickets will be generated once this booking is confirmed.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-white/10 dark:bg-white/5">
                        <th className="p-3">Ticket ID</th>
                        <th className="p-3">Attendee</th>
                        <th className="p-3">Category</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                      {detail.tickets.map((t) => (
                        <tr key={t.id}>
                          <td className="p-3 font-mono font-semibold">{t.ticket_code}</td>
                          <td className="p-3">{t.attendee_name || detail.customer_name}</td>
                          <td className="p-3">{t.category_name}</td>
                          <td className="p-3">
                            <span className="rounded-full border border-white/10 px-2 py-0.5 uppercase">
                              {t.status}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={loadingQrId === t.id}
                                onClick={() => handleViewQr(t)}
                                className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-[11px] font-semibold hover:bg-white/10 disabled:opacity-50"
                                title="View QR Code"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                {loadingQrId === t.id ? "Loading..." : "View QR"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadProtectedFile(`/tickets/${t.id}/pdf`, `${t.ticket_code}.pdf`)
                                }
                                className="rounded border border-white/10 p-1.5 hover:bg-white/5"
                                title="Download Single PDF"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              {t.status === "active" && hasPermission("tickets:reissue") && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiFetch(`/tickets/${t.id}/reissue`, { method: "POST" });
                                    await openDetail(detail.id);
                                    setFeedback({ type: "ok", msg: `Reissued QR token for ${t.ticket_code}` });
                                  }}
                                  className="rounded border border-white/10 p-1.5 hover:bg-white/5"
                                  title="Reissue QR (rotate token)"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {hasPermission("notifications:send") && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleSendWhatsApp(detail.id, t.id)}
                                    className="rounded border border-emerald-500/30 p-1.5 text-emerald-500 hover:bg-emerald-500/10"
                                    title="Send this ticket via WhatsApp"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSendEmail(detail.id, t.id)}
                                    className="rounded border border-sky-500/30 p-1.5 text-sky-400 hover:bg-sky-500/10"
                                    title="Send this ticket via Email"
                                  >
                                    <Mail className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                              {hasPermission("bookings:cancel") && (
                                <button
                                  type="button"
                                  disabled={actionBusy === `delete-ticket-${t.id}`}
                                  onClick={() => void handleDeleteTicket(t)}
                                  className="rounded border border-rose-500/30 p-1.5 text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
                                  title="Delete Ticket"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Payment Ledger History */}
            {detail.payments.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-bold">Payment &amp; Refund History</h4>
                <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-white/10 dark:bg-white/5">
                        <th className="p-3">Date</th>
                        <th className="p-3">Type</th>
                        <th className="p-3">Method</th>
                        <th className="p-3">Reference</th>
                        <th className="p-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                      {detail.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="p-3 text-slate-500">
                            {new Date(p.paid_at).toLocaleString()}
                          </td>
                          <td className="p-3 capitalize">{p.payment_type}</td>
                          <td className="p-3 uppercase">{p.payment_method}</td>
                          <td className="p-3 font-mono">{p.reference_number || "—"}</td>
                          <td
                            className={`p-3 text-right font-semibold ${
                              p.payment_type === "refund" ? "text-rose-400" : "text-emerald-500"
                            }`}
                          >
                            {p.payment_type === "refund" ? "-" : "+"}
                            {formatCurrency(p.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Notification Delivery History for this Booking */}
            {bookingLogs.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-bold">WhatsApp &amp; Email Delivery History</h4>
                <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-white/10 dark:bg-white/5">
                        <th className="p-3">Channel</th>
                        <th className="p-3">Recipient</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Details</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                      {bookingLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="p-3 font-semibold capitalize">{log.channel}</td>
                          <td className="p-3">{log.recipient || "—"}</td>
                          <td className="p-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                log.status === "sent" || log.status === "delivered"
                                  ? "bg-emerald-500/15 text-emerald-500"
                                  : log.status === "failed"
                                  ? "bg-rose-500/15 text-rose-500"
                                  : "bg-amber-500/15 text-amber-500"
                              }`}
                            >
                              {log.status}
                            </span>
                          </td>
                          <td className="max-w-xs truncate p-3 text-slate-500">
                            {log.error_message || log.provider_message_id || "—"}
                          </td>
                          <td className="p-3 text-right">
                            {log.status === "failed" && hasPermission("notifications:send") && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await apiFetch<BookingNotification>(
                                    `/notifications/${log.id}/resend`,
                                    { method: "POST" }
                                  );
                                  await loadBookingLogs(detail.id);
                                  setDetailFeedback({
                                    type: res.status === "failed" ? "err" : "ok",
                                    msg:
                                      res.status === "failed"
                                        ? `Resend failed: ${res.error_message || "Check provider config"}`
                                        : `Resent successfully (${res.status})`,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 font-semibold hover:bg-white/5"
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
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Custom Email / WhatsApp Delivery Modal */}
      {mounted && deliveryModal && detail && createPortal(
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white p-6 text-slate-900 shadow-2xl dark:bg-[#121620] dark:text-white">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold">
                {deliveryModal === "whatsapp"
                  ? "Send Tickets via WhatsApp Cloud API"
                  : "Send Tickets via Email (PDF Attachment)"}
              </h4>
              <button type="button" onClick={() => setDeliveryModal(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (deliveryModal === "whatsapp") {
                  await handleSendWhatsApp(
                    detail.id,
                    deliveryForm.ticket_id || undefined,
                    deliveryForm.recipient || undefined,
                    deliveryForm.custom_note || undefined
                  );
                } else {
                  await handleSendEmail(
                    detail.id,
                    deliveryForm.ticket_id || undefined,
                    deliveryForm.recipient || undefined,
                    deliveryForm.custom_note || undefined,
                    deliveryForm.email_type
                  );
                }
                setDeliveryModal(null);
              }}
              className="mt-4 space-y-3"
            >
              {deliveryModal === "email" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    Email Template Type
                  </label>
                  <select
                    value={deliveryForm.email_type}
                    onChange={(e) =>
                      setDeliveryForm({ ...deliveryForm, email_type: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                  >
                    <option value="ticket_delivery">Official Passes + PDF</option>
                    <option value="booking_confirmation">Booking Confirmation + PDF</option>
                    <option value="ticket_resend">Ticket Resend + PDF</option>
                    <option value="cancellation">Cancellation Notice (No PDF)</option>
                    <option value="admin_manual">Custom Admin Message</option>
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  {deliveryModal === "whatsapp" ? "Recipient Phone" : "Recipient Email"}
                </label>
                <input
                  required
                  type={deliveryModal === "email" ? "email" : "text"}
                  placeholder={
                    deliveryModal === "whatsapp" ? "+9198..." : "customer@example.com"
                  }
                  value={deliveryForm.recipient}
                  onChange={(e) =>
                    setDeliveryForm({ ...deliveryForm, recipient: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Pass Scope
                </label>
                <select
                  value={deliveryForm.ticket_id}
                  onChange={(e) =>
                    setDeliveryForm({ ...deliveryForm, ticket_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                >
                  <option value="">
                    All Tickets Combined PDF ({detail.tickets.length} passes)
                  </option>
                  {detail.tickets.map((t) => (
                    <option key={t.id} value={t.id}>
                      Single Pass: {t.ticket_code} ({t.attendee_name || detail.customer_name})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Personal Note (optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional gate instructions or concierge message..."
                  value={deliveryForm.custom_note}
                  onChange={(e) =>
                    setDeliveryForm({ ...deliveryForm, custom_note: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeliveryModal(null)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-brand-500 px-5 py-2 text-xs font-bold text-slate-950"
                >
                  Send Now
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* QR Preview Modal */}
      {mounted && qrPreview && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => {
            if (qrPreview.url) URL.revokeObjectURL(qrPreview.url);
            setQrPreview(null);
          }}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white p-6 text-center text-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
              Admission QR Pass
            </p>
            <p className="mt-1 font-mono text-sm font-bold">{qrPreview.code}</p>
            <img src={qrPreview.url} alt={qrPreview.code} className="mx-auto mt-3 h-56 w-56 rounded-lg border border-slate-200 p-2" />
            <button
              type="button"
              onClick={() => {
                if (qrPreview.url) URL.revokeObjectURL(qrPreview.url);
                setQrPreview(null);
              }}
              className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
            >
              Close
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Edit Customer Info Modal */}
      {mounted && editModal && detail && createPortal(
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white p-6 text-slate-900 shadow-2xl dark:bg-[#121620] dark:text-white">
            <h4 className="text-base font-bold">Edit Customer Details</h4>
            <form onSubmit={handleUpdateCustomer} className="mt-4 space-y-3">
              <input
                required
                placeholder="Customer Full Name"
                value={editForm.customer_name}
                onChange={(e) => setEditForm({ ...editForm, customer_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                required
                placeholder="Phone Number"
                value={editForm.customer_phone}
                onChange={(e) => setEditForm({ ...editForm, customer_phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                type="email"
                placeholder="Email Address"
                value={editForm.customer_email}
                onChange={(e) => setEditForm({ ...editForm, customer_email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                placeholder="City"
                value={editForm.customer_city}
                onChange={(e) => setEditForm({ ...editForm, customer_city: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <textarea
                rows={2}
                placeholder="Notes"
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditModal(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy === "edit"}
                  className="rounded-xl bg-brand-500 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-60"
                >
                  {actionBusy === "edit" ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Record Payment Modal */}
      {mounted && paymentModal && detail && createPortal(
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white p-6 text-slate-900 shadow-2xl dark:bg-[#121620] dark:text-white">
            <h4 className="text-base font-bold">Record Payment</h4>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-3">
              <input
                type="number"
                min={1}
                step="0.01"
                required
                placeholder="Amount"
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <select
                value={payForm.payment_method}
                onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
              <input
                placeholder="Reference Number"
                value={payForm.reference_number}
                onChange={(e) => setPayForm({ ...payForm, reference_number: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModal(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy === "payment"}
                  className="rounded-xl bg-brand-500 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-60"
                >
                  {actionBusy === "payment" ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Cancel Confirmation Modal */}
      {mounted && cancelModal && detail && createPortal(
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white p-6 text-slate-900 shadow-2xl dark:bg-[#121620] dark:text-white">
            <h4 className="text-base font-bold text-rose-500">Cancel Booking {detail.booking_reference}?</h4>
            <p className="mt-1 text-xs text-slate-500">
              All unused active QR passes will immediately become invalid and capacity will return to inventory.
            </p>
            <form onSubmit={handleCancelBooking} className="mt-4 space-y-3">
              <textarea
                required
                rows={3}
                placeholder="Reason for cancellation..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelModal(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={actionBusy === "cancel"}
                  className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {actionBusy === "cancel" ? "Cancelling..." : "Confirm Cancellation"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Refund Modal */}
      {mounted && refundModal && detail && createPortal(
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white p-6 text-slate-900 shadow-2xl dark:bg-[#121620] dark:text-white">
            <h4 className="text-base font-bold text-amber-500">Refund Booking {detail.booking_reference}</h4>
            <form onSubmit={handleRefundBooking} className="mt-4 space-y-3">
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder="Refund Amount"
                value={refundForm.refund_amount}
                onChange={(e) => setRefundForm({ ...refundForm, refund_amount: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <select
                value={refundForm.payment_method}
                onChange={(e) => setRefundForm({ ...refundForm, payment_method: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="other">Other</option>
              </select>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={refundForm.invalidate_tickets}
                  onChange={(e) =>
                    setRefundForm({ ...refundForm, invalidate_tickets: e.target.checked })
                  }
                />
                Invalidate all issued QR tickets on refund
              </label>
              <textarea
                rows={2}
                placeholder="Refund notes / reason..."
                value={refundForm.reason}
                onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRefundModal(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy === "refund"}
                  className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-60"
                >
                  {actionBusy === "refund" ? "Processing..." : "Process Refund"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </AdminShell>
  );
}
