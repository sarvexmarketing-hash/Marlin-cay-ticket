"use client";

import { FormEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, ClipboardEdit, Loader2, PhoneCall, X } from "lucide-react";
import {
  TicketCategory,
  formatCurrency,
  submitPassEnquiry,
} from "@/lib/api";
import { OrnateCorners } from "@/components/Ornament";

interface PassEnquiryModalProps {
  open: boolean;
  onClose: () => void;
  eventId: string;
  eventName: string;
  categories: TicketCategory[];
  initialCategoryId?: string;
  initialQuantity?: number;
}

export function PassEnquiryModal({
  open,
  onClose,
  eventId,
  eventName,
  categories,
  initialCategoryId = "",
  initialQuantity = 1,
}: PassEnquiryModalProps) {
  const [mounted, setMounted] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [quantity, setQuantity] = useState(initialQuantity);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setCategoryId(initialCategoryId);
      setQuantity(initialQuantity || 1);
      setError(null);
      setSubmittedMsg(null);
    }
  }, [open, initialCategoryId, initialQuantity]);

  if (!open || !mounted) return null;

  const selectedCat = categories.find((c) => c.id === categoryId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const res = await submitPassEnquiry({
      event_id: eventId,
      ticket_category_id: categoryId || null,
      preferred_category: selectedCat ? selectedCat.name : "General Pass Enquiry",
      requested_quantity: quantity,
      customer_name: customerName,
      customer_phone: customerPhone,
      notes: notes.trim() || null,
    });

    setSubmitting(false);
    if (res.error) {
      setError(res.error);
      return;
    }

    setSubmittedMsg(
      res.data?.message ||
        "Thank you! Our team has received your enquiry and will call you shortly."
    );
    setCustomerName("");
    setCustomerPhone("");
    setNotes("");
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-silver-chrome/35 bg-charcoal p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <OrnateCorners />
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full border border-white/15 p-1.5 text-silver-muted hover:text-white"
          aria-label="Close enquiry dialog"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-silver-chrome/45 bg-white/10 text-white">
            <ClipboardEdit className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-silver-muted">
              Callback Request
            </p>
            <h3 className="font-display text-lg font-bold uppercase tracking-wider text-white">
              Enquire About Passes
            </h3>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-silver-muted">
          Leave your name and phone number for <span className="text-white">{eventName}</span>. Our team will call you to confirm availability and assist with your booking.
        </p>
        <p className="mt-1.5 text-[11px] text-silver-muted">
          Concierge Desk:{" "}
          <span className="font-mono text-silver">6301524134</span>,{" "}
          <span className="font-mono text-silver">6304135338</span>,{" "}
          <span className="font-mono text-silver">6304442542</span>
        </p>

        {submittedMsg ? (
          <div className="mt-6 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-5 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-300" />
            <h4 className="mt-3 font-display text-base font-bold uppercase tracking-wider text-white">
              Enquiry Submitted
            </h4>
            <p className="mt-2 text-xs leading-relaxed text-emerald-100/90">
              {submittedMsg}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.16em] text-obsidian transition hover:brightness-105"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-silver">
                Your Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full rounded-xl border border-white/15 bg-obsidian px-4 py-2.5 text-sm text-white placeholder-silver-muted/60 focus:border-white/50 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-silver">
                Phone / WhatsApp Number *
              </label>
              <input
                type="tel"
                required
                minLength={7}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                className="w-full rounded-xl border border-white/15 bg-obsidian px-4 py-2.5 text-sm text-white placeholder-silver-muted/60 focus:border-white/50 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-silver">
                  Pass Type
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-obsidian px-3 py-2.5 text-sm text-white focus:border-white/50 focus:outline-none"
                >
                  <option value="">General Enquiry</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({formatCurrency(cat.price, cat.currency)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-silver">
                  Passes
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                  }
                  className="w-full rounded-xl border border-white/15 bg-obsidian px-3 py-2.5 text-sm text-white focus:border-white/50 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-silver">
                Message (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred callback time or table questions..."
                className="w-full rounded-xl border border-white/15 bg-obsidian px-4 py-2 text-sm text-white placeholder-silver-muted/60 focus:border-white/50 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-5 py-3 text-xs font-bold uppercase tracking-[0.18em] text-obsidian shadow-[0_0_25px_rgba(226,232,240,0.2)] transition hover:brightness-105 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending Enquiry...
                </>
              ) : (
                <>
                  <PhoneCall className="h-4 w-4" />
                  Request Callback
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
