"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MessageCircle, Phone, X } from "lucide-react";
import {
  buildWhatsAppBookingUrl,
  formatDisplayPhone,
  parsePhoneNumbers,
  toTelHref,
} from "@/lib/api";
import { OrnateCorners } from "@/components/Ornament";

interface ConciergePickerModalProps {
  mode: "call" | "whatsapp" | null;
  onClose: () => void;
  eventName: string;
  phoneNumbersRaw?: string;
  whatsappNumbersRaw?: string;
  categoryName?: string;
  quantity?: number;
}

export function ConciergePickerModal({
  mode,
  onClose,
  eventName,
  phoneNumbersRaw,
  whatsappNumbersRaw,
  categoryName,
  quantity,
}: ConciergePickerModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mode || !mounted) return null;

  const numbers = parsePhoneNumbers(
    mode === "whatsapp" ? whatsappNumbersRaw : phoneNumbersRaw
  );
  const isWhatsApp = mode === "whatsapp";

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-silver-chrome/35 bg-charcoal p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <OrnateCorners />
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full border border-white/15 p-1.5 text-silver-muted hover:text-white"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-silver-chrome/45 bg-white/10 text-white">
            {isWhatsApp ? (
              <MessageCircle className="h-5 w-5" />
            ) : (
              <Phone className="h-5 w-5" />
            )}
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-silver-muted">
              Concierge Booking Desk
            </p>
            <h3 className="font-display text-lg font-bold uppercase tracking-wider text-white">
              {isWhatsApp ? "WhatsApp to Book" : "Call to Book"}
            </h3>
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-silver-muted">
          {isWhatsApp
            ? categoryName
              ? `Choose any concierge line below to send a prefilled WhatsApp inquiry for ${quantity || 1} ${categoryName} pass(es) — ${eventName}.`
              : `Choose any concierge line below to message our booking desk on WhatsApp for ${eventName}.`
            : `Select any concierge line below to call our booking desk directly for ${eventName}.`}
        </p>

        <div className="mt-5 space-y-3">
          {numbers.map((num, idx) => {
            const href = isWhatsApp
              ? buildWhatsAppBookingUrl(num, eventName, categoryName, quantity)
              : toTelHref(num);
            return (
              <a
                key={num}
                href={href}
                target={isWhatsApp ? "_blank" : undefined}
                rel={isWhatsApp ? "noopener noreferrer" : undefined}
                onClick={onClose}
                className="flex items-center justify-between rounded-2xl border border-silver-chrome/25 bg-obsidian/90 px-5 py-4 transition hover:border-white hover:bg-white/5"
              >
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-silver-muted">
                    Concierge Line {idx + 1}
                  </span>
                  <span className="mt-0.5 block font-mono text-base font-bold text-white">
                    {formatDisplayPhone(num)}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-obsidian">
                  {isWhatsApp ? (
                    <>
                      <MessageCircle className="h-3.5 w-3.5" /> Chat
                    </>
                  ) : (
                    <>
                      <Phone className="h-3.5 w-3.5" /> Call
                    </>
                  )}
                </span>
              </a>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}
