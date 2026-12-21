"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  TicketCategory,
  formatCurrency,
  submitPassEnquiry,
} from "@/lib/api";
import { OrnateCorners } from "@/components/Ornament";

const PAYMENT_WHATSAPP_NUMBER = "916304135338";
const PAYMENT_WHATSAPP_DISPLAY = "+91 63041 35338";
const MERCHANT_NAME = "ADHIKARI INFRA AND HOSPITALITY";
const MERCHANT_UPI_ID = "ADHIKARIINFRAANDHOSPITALITY.eazypay@icici";

interface BookNowModalProps {
  open: boolean;
  onClose: () => void;
  eventId: string;
  eventName: string;
  categories: TicketCategory[];
  initialCategoryId?: string;
  initialQuantity?: number;
}

export function BookNowModal({
  open,
  onClose,
  eventId,
  eventName,
  categories,
  initialCategoryId = "",
  initialQuantity = 1,
}: BookNowModalProps) {
  const [mounted, setMounted] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [utrRef, setUtrRef] = useState("");
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [loggedNote, setLoggedNote] = useState(false);

  const bookableCats = categories.filter(
    (c) => c.status === "active" && c.remaining_quantity > 0
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const defaultCat =
      bookableCats.find((c) => c.id === initialCategoryId) || bookableCats[0];
    setCategoryId(defaultCat?.id || "");
    setQuantity(Math.max(1, initialQuantity || 1));
    setLoggedNote(false);
  }, [open, initialCategoryId, initialQuantity]);

  if (!open || !mounted) return null;

  const selectedCat =
    bookableCats.find((c) => c.id === categoryId) || bookableCats[0];
  const unitPrice = selectedCat ? Number(selectedCat.price) || 0 : 0;
  const totalAmount = unitPrice * quantity;
  const maxQty = selectedCat
    ? Math.max(1, Math.min(10, selectedCat.remaining_quantity))
    : 10;

  const upiDeepLink = `upi://pay?pa=${encodeURIComponent(
    MERCHANT_UPI_ID
  )}&pn=${encodeURIComponent(MERCHANT_NAME)}&tr=EZYS6304135338&cu=INR&mc=5812${
    totalAmount > 0 ? `&am=${totalAmount.toFixed(2)}` : ""
  }&tn=${encodeURIComponent(`${eventName} - ${selectedCat?.name || "Pass"} x${quantity}`)}`;

  const whatsappText = [
    `Hello Marlin Cay Team,`,
    `I am booking ${quantity} x ${selectedCat?.name || "Event"} pass(es) for *${eventName}*.`,
    totalAmount > 0 ? `Total Paid: ${formatCurrency(totalAmount, selectedCat?.currency || "INR")}` : "",
    customerName.trim() ? `Name: ${customerName.trim()}` : "",
    customerPhone.trim() ? `Mobile: ${customerPhone.trim()}` : "",
    utrRef.trim() ? `UPI Ref / UTR: ${utrRef.trim()}` : "",
    `I have completed the payment to the ${MERCHANT_NAME} QR code and am attaching my payment screenshot here. Please verify and send my entry tickets on WhatsApp.`,
  ]
    .filter(Boolean)
    .join("\n");

  const whatsappHref = `https://wa.me/${PAYMENT_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    whatsappText
  )}`;

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(MERCHANT_UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleSendWhatsAppProof = () => {
    // Also record lead in Admin Pass Enquiries if visitor shared name & phone
    if (customerName.trim().length >= 2 && customerPhone.trim().length >= 7 && !loggedNote) {
      setLoggedNote(true);
      void submitPassEnquiry({
        event_id: eventId,
        ticket_category_id: selectedCat?.id || null,
        preferred_category: selectedCat?.name || "Pass Booking",
        requested_quantity: quantity,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        notes: `Book Now UPI QR Payment submitted (${formatCurrency(
          totalAmount,
          selectedCat?.currency || "INR"
        )})${utrRef.trim() ? ` | UTR: ${utrRef.trim()}` : ""} — customer sending screenshot to WhatsApp ${PAYMENT_WHATSAPP_DISPLAY}.`,
      });
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/88 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-silver-chrome/35 bg-charcoal p-6 shadow-2xl sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <OrnateCorners />
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full border border-white/15 p-2 text-silver-muted transition hover:text-white"
          aria-label="Close Book Now dialog"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-silver-chrome/45 bg-white/10 text-white">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-gold">
              Scan, Pay &amp; Confirm on WhatsApp
            </p>
            <h3 className="font-display text-lg font-bold uppercase tracking-wider text-white sm:text-xl">
              Book Now — {eventName}
            </h3>
          </div>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-12">
          {/* Left: ICICI QR Card */}
          <div className="flex flex-col items-center rounded-2xl border border-white/15 bg-obsidian/90 p-4 text-center md:col-span-5">
            <div className="w-full max-w-[235px] overflow-hidden rounded-2xl border border-white/15 bg-white shadow-xl">
              <img
                src="/images/upi-payment-qr.jpg"
                alt="ICICI Bank Scan and Pay QR — Adhikari Infra and Hospitality"
                className="h-auto w-full object-contain"
              />
            </div>

            <div className="mt-3 w-full space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left">
                <div className="min-w-0">
                  <span className="block text-[9px] uppercase tracking-widest text-silver-muted">
                    UPI ID
                  </span>
                  <span className="block truncate font-mono text-[11px] font-semibold text-white">
                    {MERCHANT_UPI_ID}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-white/20"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={upiDeepLink}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-gold/40 bg-gold/10 px-2.5 py-2 text-[11px] font-semibold text-gold-light hover:bg-gold/20"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open UPI App
                </a>
                <a
                  href="/images/upi-payment-qr.jpg"
                  download="Marlin-Cay-Payment-QR.jpg"
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-[11px] font-semibold text-silver hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save QR
                </a>
              </div>
            </div>
          </div>

          {/* Right: Tier Selection, Total & WhatsApp Confirmation */}
          <div className="flex flex-col justify-between space-y-4 md:col-span-7">
            <div className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-silver-muted">
                  1. Select Pass Tier &amp; Quantity
                </label>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <select
                    value={selectedCat?.id || ""}
                    onChange={(e) => {
                      setCategoryId(e.target.value);
                      setQuantity(1);
                    }}
                    className="rounded-xl border border-white/15 bg-obsidian px-3.5 py-2.5 text-sm text-white focus:border-gold focus:outline-none sm:col-span-2"
                  >
                    {bookableCats.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {formatCurrency(c.price, c.currency)}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center justify-between rounded-xl border border-white/15 bg-obsidian px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-white/20 text-white hover:bg-white/10"
                      aria-label="Decrease passes"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono text-sm font-bold text-white">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-white/20 text-white hover:bg-white/10"
                      aria-label="Increase passes"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-gold/30 bg-obsidian px-4 py-3">
                <div>
                  <span className="block text-[10px] uppercase tracking-[0.2em] text-silver-muted">
                    Amount to Pay via QR
                  </span>
                  <span className="text-xs text-silver">
                    {quantity} × {selectedCat?.name || "Pass"}
                  </span>
                </div>
                <span className="font-display text-2xl font-bold text-gold-light">
                  {formatCurrency(totalAmount, selectedCat?.currency || "INR")}
                </span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your Full Name (optional)"
                  className="rounded-xl border border-white/15 bg-obsidian px-3.5 py-2.5 text-xs text-white placeholder-silver-muted/60 focus:border-gold focus:outline-none"
                />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Your WhatsApp Number (optional)"
                  className="rounded-xl border border-white/15 bg-obsidian px-3.5 py-2.5 text-xs text-white placeholder-silver-muted/60 focus:border-gold focus:outline-none"
                />
              </div>

              <input
                type="text"
                value={utrRef}
                onChange={(e) => setUtrRef(e.target.value)}
                placeholder="UPI Ref / UTR Number after paying (optional)"
                className="w-full rounded-xl border border-white/15 bg-obsidian px-3.5 py-2.5 font-mono text-xs text-white placeholder-silver-muted/60 focus:border-gold focus:outline-none"
              />

              <div className="space-y-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-xs text-silver">
                <p className="font-semibold text-white">How ticket delivery works:</p>
                <p>1. Scan the ICICI Bank QR code and complete your UPI payment.</p>
                <p>
                  2. Tap below and send your <strong className="text-white">payment screenshot / QR receipt</strong> on WhatsApp to{" "}
                  <span className="font-mono font-semibold text-white">
                    {PAYMENT_WHATSAPP_DISPLAY}
                  </span>
                  .
                </p>
                <p>
                  3. After verifying your payment, we will issue and send your official QR passes directly on WhatsApp.
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleSendWhatsAppProof}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-5 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-obsidian shadow-[0_0_24px_rgba(226,232,240,0.22)] transition hover:brightness-105"
              >
                <MessageCircle className="h-4 w-4" />
                Send Payment Proof on WhatsApp ({PAYMENT_WHATSAPP_DISPLAY})
              </a>
              <p className="flex items-center justify-center gap-1.5 text-[11px] text-silver-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Tickets are issued and sent on WhatsApp after payment verification.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
