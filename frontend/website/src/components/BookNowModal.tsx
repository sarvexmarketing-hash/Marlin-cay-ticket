"use client";

import { FormEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  HelpCircle,
  Loader2,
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
  const [customerEmail, setCustomerEmail] = useState("");
  const [utrRef, setUtrRef] = useState("");
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedWhatsappUrl, setSubmittedWhatsappUrl] = useState<string | null>(null);
  const [showUtrHelp, setShowUtrHelp] = useState(false);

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
    setFormError(null);
    setSubmittedWhatsappUrl(null);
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

  const buildWhatsappHref = (name: string, phone: string, email: string, utr: string) => {
    const whatsappText = [
      `Hello Marlin Cay Team,`,
      `I am booking ${quantity} x ${selectedCat?.name || "Event"} pass(es) for *${eventName}*.`,
      totalAmount > 0
        ? `Amount Paid: ${formatCurrency(totalAmount, selectedCat?.currency || "INR")}`
        : "",
      `Name: ${name}`,
      `WhatsApp Number: ${phone}`,
      `Email: ${email}`,
      `UTR / Transaction Ref: ${utr}`,
      `I have completed the payment to the ${MERCHANT_NAME} QR code and am attaching my payment screenshot here. Please verify and send my entry tickets on WhatsApp.`,
    ]
      .filter(Boolean)
      .join("\n");

    return `https://wa.me/${PAYMENT_WHATSAPP_NUMBER}?text=${encodeURIComponent(
      whatsappText
    )}`;
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(MERCHANT_UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleSubmitProof = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const phoneDigits = cleanPhone.replace(/[^\d]/g, "");
    const cleanEmail = customerEmail.trim();
    const cleanUtr = utrRef.trim();

    if (cleanName.length < 2) {
      setFormError("Please enter your full name for the ticket.");
      return;
    }
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setFormError("Please enter a valid WhatsApp mobile number.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError("Please enter a valid email address.");
      return;
    }
    if (cleanUtr.length < 6) {
      setFormError("Please enter your UPI Reference / UTR number (minimum 6 characters).");
      return;
    }

    setSubmitting(true);
    const res = await submitPassEnquiry({
      event_id: eventId,
      ticket_category_id: selectedCat?.id || null,
      preferred_category: selectedCat?.name || "Pass Booking",
      requested_quantity: quantity,
      customer_name: cleanName,
      customer_phone: cleanPhone,
      customer_email: cleanEmail,
      notes: `[UPI PAYMENT SUBMITTED] UTR: ${cleanUtr} | Amount: ${formatCurrency(
        totalAmount,
        selectedCat?.currency || "INR"
      )} | Pass: ${selectedCat?.name || "Pass"} x ${quantity}`,
    });
    setSubmitting(false);

    if (res.error) {
      setFormError(res.error);
      return;
    }

    const waUrl = buildWhatsappHref(cleanName, cleanPhone, cleanEmail, cleanUtr);
    setSubmittedWhatsappUrl(waUrl);
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/88 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-3xl overflow-x-hidden overflow-y-auto rounded-3xl border border-silver-chrome/35 bg-charcoal p-4 shadow-2xl sm:p-8"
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

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-12">
          {/* QR Card: below details on mobile, left column on desktop */}
          <div className="order-2 flex min-w-0 flex-col items-center rounded-2xl border border-white/15 bg-obsidian/90 p-4 text-center md:order-1 md:col-span-5">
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

          {/* Details & Form: first on mobile, right column on desktop */}
          <div className="order-1 flex min-w-0 flex-col justify-between md:order-2 md:col-span-7">
            {submittedWhatsappUrl ? (
              <div className="my-auto space-y-4 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-6 text-center">
                <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-300" />
                <h4 className="font-display text-lg font-bold uppercase tracking-wider text-white">
                  Payment Submitted to Desk
                </h4>
                <p className="text-xs leading-relaxed text-emerald-100/90">
                  Your details (Name, WhatsApp, Email &amp; UTR <span className="font-mono font-bold text-white">{utrRef.trim()}</span>) are now recorded in the Marlin Cay Admin Portal. Send your payment screenshot in WhatsApp so we can issue and send your QR tickets.
                </p>
                <div className="rounded-2xl border-2 border-amber-400/70 bg-amber-500/15 p-3.5 text-center">
                  <p className="text-sm font-black uppercase tracking-wide text-amber-200 sm:text-base">
                    IF YOU DO NOT GET THE CONFIRMATION MAIL WITHIN 10 MINUTES, PLEASE CALL US:
                  </p>
                  <p className="mt-1.5 font-mono text-sm font-black tracking-wider text-white sm:text-base">
                    <a href="tel:+916301524134" className="underline">6301524134</a> •{" "}
                    <a href="tel:+916304135338" className="underline">6304135338</a> •{" "}
                    <a href="tel:+916304442542" className="underline">6304442542</a>
                  </p>
                </div>
                <a
                  href={submittedWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-5 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-obsidian transition hover:brightness-105"
                >
                  <MessageCircle className="h-4 w-4" />
                  Open WhatsApp ({PAYMENT_WHATSAPP_DISPLAY})
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full rounded-full border border-white/15 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-silver hover:text-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitProof} className="space-y-3.5">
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
                      className="w-full min-w-0 rounded-xl border border-white/15 bg-obsidian px-3.5 py-2.5 text-sm text-white focus:border-gold focus:outline-none sm:col-span-2"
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

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-silver-muted">
                    2. Enter Your Details &amp; Paid UTR Number *
                  </p>
                  {formError && (
                    <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      <span>{formError}</span>
                    </div>
                  )}
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-silver">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Name on ticket"
                        className="w-full rounded-xl border border-white/15 bg-obsidian px-3.5 py-2.5 text-xs text-white placeholder-silver-muted/60 focus:border-gold focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-silver">
                        WhatsApp Number *
                      </label>
                      <input
                        type="tel"
                        required
                        minLength={7}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="e.g. 9876543210"
                        className="w-full rounded-xl border border-white/15 bg-obsidian px-3.5 py-2.5 text-xs text-white placeholder-silver-muted/60 focus:border-gold focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-silver">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-white/15 bg-obsidian px-3.5 py-2.5 text-xs text-white placeholder-silver-muted/60 focus:border-gold focus:outline-none"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-silver">
                          UPI Ref / UTR Number *
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowUtrHelp((v) => !v)}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-gold-light hover:underline"
                        >
                          <HelpCircle className="h-3 w-3" />
                          {showUtrHelp ? "Hide UTR Sample" : "Where is UTR?"}
                        </button>
                      </div>
                      <input
                        type="text"
                        required
                        minLength={6}
                        value={utrRef}
                        onChange={(e) => setUtrRef(e.target.value)}
                        placeholder="12-digit UTR (e.g. 466666874496)"
                        className="w-full rounded-xl border border-white/15 bg-obsidian px-3.5 py-2.5 font-mono text-xs text-white placeholder-silver-muted/60 focus:border-gold focus:outline-none"
                      />
                    </div>
                  </div>

                  {showUtrHelp && (
                    <div className="mt-3 rounded-2xl border border-gold/35 bg-obsidian/95 p-3.5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <img
                          src="/images/utr-reference.jpg"
                          alt="Sample PhonePe payment receipt showing 12-digit UTR number under Transfer Details"
                          className="mx-auto w-36 shrink-0 rounded-xl border border-white/15 object-contain sm:mx-0"
                        />
                        <div className="space-y-1.5 text-xs text-silver">
                          <p className="font-semibold text-white">
                            How to find your 12-digit UTR Number:
                          </p>
                          <p>
                            Open <strong className="text-white">Transfer Details</strong> on your payment receipt and copy the{" "}
                            <span className="font-mono font-bold text-gold-light">UTR: 466666874496</span>{" "}
                            (12 digits).
                          </p>
                          <p className="text-[11px] text-silver-muted">
                            Do not copy the longer PhonePe Transaction ID (<span className="font-mono">T2612...</span>). In GPay / Paytm, copy the 12-digit <strong className="text-silver">UPI Ref No. / UPI Transaction ID</strong>.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-silver">
                  <p>
                    1. Pay via the ICICI Bank QR code, then enter your <strong className="text-white">UTR number, Name, WhatsApp &amp; Email</strong> above.
                  </p>
                  <p>
                    2. Press below to log your payment in our desk &amp; attach your screenshot on WhatsApp (<span className="font-mono text-white">{PAYMENT_WHATSAPP_DISPLAY}</span>). We&rsquo;ll send your QR tickets on WhatsApp &amp; Email!
                  </p>
                </div>

                <div className="rounded-2xl border-2 border-amber-400/70 bg-amber-500/15 p-3 text-center">
                  <p className="text-xs font-black uppercase tracking-wide text-amber-200 sm:text-sm">
                    IF YOU DID NOT GET THE CONFIRMATION MAIL WITHIN 10 MINS, GIVE US A CALL:
                  </p>
                  <p className="mt-1 font-mono text-sm font-black tracking-wider text-white">
                    <a href="tel:+916301524134" className="hover:underline">6301524134</a> •{" "}
                    <a href="tel:+916304135338" className="hover:underline">6304135338</a> •{" "}
                    <a href="tel:+916304442542" className="hover:underline">6304442542</a>
                  </p>
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-5 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-obsidian shadow-[0_0_24px_rgba(226,232,240,0.22)] transition hover:brightness-105 disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving &amp; Opening WhatsApp...
                      </>
                    ) : (
                      <>
                        <MessageCircle className="h-4 w-4 shrink-0" />
                        <span>Send Payment Proof on WhatsApp to Confirm Your Ticket</span>
                      </>
                    )}
                  </button>
                  <p className="flex items-center justify-center gap-1.5 text-[11px] text-silver-muted">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    Details reflect immediately in our Admin Portal for ticket generation.
                  </p>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
