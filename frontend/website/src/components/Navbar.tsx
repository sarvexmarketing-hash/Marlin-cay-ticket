"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, MessageCircle, Phone, ShieldCheck, X } from "lucide-react";
import { ConciergePickerModal } from "@/components/ConciergePickerModal";

interface NavbarProps {
  eventName?: string;
  organizerPhone?: string;
  organizerWhatsapp?: string;
}

export function Navbar({
  eventName = "Sounds of Sands 2027",
  organizerPhone = "+916304442542, +916301524134, +916304135338",
  organizerWhatsapp = "+916304442542, +916301524134, +916304135338",
}: NavbarProps) {
  const [open, setOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<"call" | "whatsapp" | null>(null);

  const navLinks = [
    { label: "THE STORY", href: "/#about" },
    { label: "EXPERIENCE", href: "/#highlights" },
    { label: "PASSES", href: "/#passes" },
    { label: "GALLERY", href: "/#gallery" },
    { label: "VENUE", href: "/#venue" },
    { label: "FAQ", href: "/#faq" },
    { label: "VERIFY PASS", href: "/verify" },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-gold/20 bg-obsidian/85 backdrop-blur-xl">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex shrink-0 items-center gap-3">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-silver-chrome/60 bg-white shadow-[0_0_20px_rgba(203,213,225,0.2)] transition group-hover:border-white">
            <img
              src="/images/marlin-cay-logo.png"
              alt="Marlin Cay Logo"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="whitespace-nowrap leading-none">
            <span className="block font-display text-base font-semibold tracking-[0.14em] text-white">
              MARLIN CAY
            </span>
            <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.28em] text-gold">
              People of the Tide
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-5 xl:flex">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-[11px] font-semibold tracking-[0.18em] text-silver/80 transition hover:text-gold-light"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 lg:flex">
          <Link
            href="/verify"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-silver transition hover:border-gold/50 hover:text-gold-light"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-gold" />
            Verify
          </Link>
          <button
            type="button"
            onClick={() => setPickerMode("call")}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-gold/40 bg-gold/5 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-light transition hover:bg-gold/15"
          >
            <Phone className="h-3.5 w-3.5" />
            Call Desk
          </button>
          <button
            type="button"
            onClick={() => setPickerMode("whatsapp")}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-obsidian shadow-[0_0_24px_rgba(226,232,240,0.22)] transition hover:brightness-105"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp
          </button>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center justify-center rounded-full border border-gold/30 p-2.5 text-gold-light xl:hidden"
          aria-label="Toggle Menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-gold/20 bg-charcoal/95 px-5 pb-6 pt-4 backdrop-blur-xl xl:hidden">
          <div className="flex flex-col gap-2">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-xs font-semibold tracking-[0.2em] text-silver hover:bg-gold/10 hover:text-gold-light"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setPickerMode("call");
                }}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-gold-light"
              >
                <Phone className="h-4 w-4" />
                Call to Book
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setPickerMode("whatsapp");
                }}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gold px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-obsidian"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      <ConciergePickerModal
        mode={pickerMode}
        onClose={() => setPickerMode(null)}
        eventName={eventName}
        phoneNumbersRaw={organizerPhone}
        whatsappNumbersRaw={organizerWhatsapp}
      />
    </header>
  );
}
