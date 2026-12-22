"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ClipboardEdit,
  Clock,
  Crown,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  QrCode,
  ShieldCheck,
  Sparkles,
  Ticket,
  Utensils,
  X,
} from "lucide-react";
import {
  PublicEvent,
  TicketCategory,
  buildWhatsAppBookingUrl,
  formatCurrency,
  formatDisplayPhone,
  formatTime12h,
  parsePhoneNumbers,
  resolveMediaUrl,
  toTelHref,
} from "@/lib/api";
import { CrestDivider, OrnateCorners } from "@/components/Ornament";
import { TechnoBackdrop } from "@/components/TechnoBackdrop";
import { ConciergePickerModal } from "@/components/ConciergePickerModal";
import { PassEnquiryModal } from "@/components/PassEnquiryModal";
import { BookNowModal } from "@/components/BookNowModal";

interface EventExperienceProps {
  event: PublicEvent;
}

const iconMap: Record<string, typeof Sparkles> = {
  sparkles: Sparkles,
  utensils: Utensils,
  crown: Crown,
  "qr-code": QrCode,
};

export function EventExperience({ event }: EventExperienceProps) {
  const [quantities, setQuantities] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    event.ticket_categories.forEach((c) => {
      init[c.id] = [
        "couple",
        "4-pax",
        "6-pax",
        "10-pax",
        "20-pax",
      ].includes(c.slug)
        ? 1
        : 2;
    });
    return init;
  });

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    caption?: string | null;
  } | null>(null);
  const [pickerState, setPickerState] = useState<{
    mode: "call" | "whatsapp";
    categoryName?: string;
    quantity?: number;
  } | null>(null);
  const [enquiryState, setEnquiryState] = useState<{
    open: boolean;
    categoryId?: string;
    quantity?: number;
  }>({ open: false });
  const [bookNowState, setBookNowState] = useState<{
    open: boolean;
    categoryId?: string;
    quantity?: number;
  }>({ open: false });

  const totalAllocated = event.ticket_categories.reduce(
    (acc, c) => acc + c.total_allocated,
    0
  );
  const totalIssued = event.ticket_categories.reduce(
    (acc, c) => acc + c.issued_quantity,
    0
  );
  const totalRemaining = Math.max(0, totalAllocated - totalIssued);
  const galleryImages = event.images.filter((i) => i.image_type === "gallery");
  const issuanceClosed = event.status === "issuance_closed";
  const phoneList = parsePhoneNumbers(event.organizer_phone);
  const whatsappList = parsePhoneNumbers(event.organizer_whatsapp);

  const formattedDate = new Date(event.event_date + "T00:00:00").toLocaleDateString(
    "en-IN",
    {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }
  );

  const setQty = (catId: string, delta: number, maxAvail: number) => {
    setQuantities((prev) => {
      const current = prev[catId] ?? 1;
      const next = Math.max(
        1,
        Math.min(Math.max(1, Math.min(10, maxAvail)), current + delta)
      );
      return { ...prev, [catId]: next };
    });
  };

  const getAvailabilityBadge = (cat: TicketCategory) => {
    if (issuanceClosed || cat.status === "paused") {
      return {
        label: issuanceClosed ? "Issuance Closed" : "Paused",
        classes: "border-amber-500/40 bg-amber-500/10 text-amber-300",
        bookable: false,
      };
    }
    if (cat.status === "sold_out" || cat.remaining_quantity <= 0) {
      return {
        label: "Sold Out",
        classes: "border-rose-500/40 bg-rose-500/10 text-rose-300",
        bookable: false,
      };
    }
    if (cat.remaining_quantity <= 15) {
      return {
        label: `Only ${cat.remaining_quantity} Available`,
        classes: "border-gold/60 bg-gold/15 text-gold-light",
        bookable: true,
      };
    }
    return {
      label: `${cat.remaining_quantity} Available`,
      classes: "border-emerald-400/35 bg-emerald-500/10 text-emerald-300",
      bookable: true,
    };
  };

  return (
    <main className="relative">
      {/* Announcement Banner */}
      {event.announcements.length > 0 && (
        <div className="border-b border-gold/25 bg-gradient-to-r from-obsidian via-gold/15 to-obsidian px-4 py-2.5 text-center text-xs">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2 tracking-wide">
            <Bell className="h-3.5 w-3.5 shrink-0 text-gold" />
            <span className="font-semibold uppercase tracking-[0.16em] text-gold-light">
              {event.announcements[0].title}
            </span>
            <span className="text-silver/90">— {event.announcements[0].content}</span>
          </div>
        </div>
      )}

      {/* 1. CINEMATIC TOMORROWLAND-STYLE HERO */}
      <section className="relative flex min-h-[88vh] items-center justify-center overflow-hidden border-b border-gold/20">
        {/* Background Visual + Sweeping Techno Stage Lasers */}
        <TechnoBackdrop imageUrl={resolveMediaUrl(event.banner_url)} />

        <div className="relative z-10 mx-auto max-w-5xl px-4 py-24 text-center sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <CrestDivider
              label={
                issuanceClosed
                  ? "RESERVATIONS CLOSED"
                  : `OFFICIAL EDITION • ${totalRemaining} PASSES REMAINING`
              }
            />

            <h1 className="mt-7 font-display text-4xl font-bold uppercase tracking-[0.06em] text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.85)] sm:text-6xl lg:text-7xl">
              {event.name}
            </h1>

            {event.subtitle && (
              <p className="mx-auto mt-4 max-w-2xl font-display text-base tracking-[0.14em] text-gold-light uppercase sm:text-xl">
                {event.subtitle}
              </p>
            )}

            <p className="mx-auto mt-6 max-w-2xl text-sm leading-relaxed text-silver/90 sm:text-base">
              {event.description}
            </p>

            {/* Monumental Date / Schedule / Venue Strip */}
            <div className="mx-auto mt-10 grid max-w-3xl gap-px overflow-hidden rounded-2xl border border-gold/30 bg-gold/20 backdrop-blur-md sm:grid-cols-3">
              <div className="bg-obsidian/85 px-5 py-4">
                <div className="flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.24em] text-gold">
                  <Calendar className="h-3.5 w-3.5" />
                  Date
                </div>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  {formattedDate}
                </p>
              </div>
              <div className="bg-obsidian/85 px-5 py-4">
                <div className="flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.24em] text-gold">
                  <Clock className="h-3.5 w-3.5" />
                  Event Time
                </div>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  {formatTime12h(event.start_time)} onwards
                </p>
              </div>
              <div className="bg-obsidian/85 px-5 py-4">
                <div className="flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.24em] text-gold">
                  <MapPin className="h-3.5 w-3.5" />
                  Realm &amp; Venue
                </div>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  {event.venue_name}, {event.city}
                </p>
              </div>
            </div>

            {/* Ornate Festival CTAs — Zero Online Checkout */}
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              {!issuanceClosed && (
                <button
                  type="button"
                  onClick={() => setBookNowState({ open: true, quantity: 1 })}
                  className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-8 py-3.5 text-xs font-bold uppercase tracking-[0.2em] text-obsidian shadow-[0_0_32px_rgba(226,232,240,0.25)] transition hover:scale-[1.02] hover:brightness-105"
                >
                  <QrCode className="h-4 w-4" />
                  Book Now (Pay via QR)
                </button>
              )}
              <a
                href="#passes"
                className="inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-white/5 px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white backdrop-blur transition hover:border-gold/50 hover:text-gold-light"
              >
                <Ticket className="h-4 w-4 text-gold" />
                Explore Passes
              </a>
              <button
                type="button"
                onClick={() => setPickerState({ mode: "whatsapp" })}
                className="inline-flex items-center gap-2.5 rounded-full border border-gold/55 bg-obsidian/70 px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-gold-light backdrop-blur transition hover:bg-gold/15"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp Concierge
              </button>
              <button
                type="button"
                onClick={() => setPickerState({ mode: "call" })}
                className="inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-white/5 px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white backdrop-blur transition hover:border-gold/50 hover:text-gold-light"
              >
                <Phone className="h-4 w-4 text-gold" />
                Call to Book
              </button>
              <button
                type="button"
                onClick={() => setEnquiryState({ open: true, quantity: 1 })}
                className="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-obsidian/70 px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white backdrop-blur transition hover:bg-white/10"
              >
                <ClipboardEdit className="h-4 w-4 text-gold" />
                Enquire About Passes
              </button>
              <Link
                href="/verify"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-silver/80 transition hover:border-gold/40 hover:text-white"
              >
                <ShieldCheck className="h-4 w-4 text-gold" />
                Verify Pass
              </Link>
            </div>

            {/* Direct Concierge Desk Numbers */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-silver-muted">
              <span className="uppercase tracking-[0.2em] text-silver/70">
                Concierge Lines:
              </span>
              {phoneList.map((ph) => (
                <a
                  key={ph}
                  href={toTelHref(ph)}
                  className="font-mono font-semibold text-silver transition hover:text-white"
                >
                  {formatDisplayPhone(ph)}
                </a>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. CHAPTER I — CONCIERGE JOURNEY STRIP */}
      <section className="border-b border-white/10 bg-charcoal/80 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                num: "I",
                title: "Choose Your Tier",
                desc: "Select your preferred pass category and reach our concierge directly via Call or WhatsApp.",
              },
              {
                num: "II",
                title: "Personal Desk Confirmation",
                desc: "Our hospitality team verifies availability and confirms your booking directly with zero checkout fees.",
              },
              {
                num: "III",
                title: "Receive Individual QR Passes",
                desc: "Each attendee is issued a unique, encrypted PDF QR pass delivered straight to WhatsApp & email.",
              },
            ].map((step) => (
              <div
                key={step.num}
                className="relative rounded-2xl border border-gold/20 bg-obsidian/75 p-6"
              >
                <OrnateCorners />
                <div className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gold/50 bg-gold/10 font-display text-sm font-bold text-gold-light">
                    {step.num}
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-semibold uppercase tracking-[0.14em] text-white">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-silver-muted">
                      {step.desc}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. CHAPTER II — THE STORY & HIGHLIGHTS (MAGAZINE EDITORIAL SPLIT) */}
      <section id="about" className="relative overflow-hidden py-24">
        <div className="pointer-events-none absolute -left-40 top-20 h-96 w-96 rounded-full bg-indigo-950/35 blur-[140px]" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <CrestDivider label="CHAPTER I • THE GATHERING" />
            <h2 className="mt-5 font-display text-3xl font-bold uppercase tracking-[0.08em] text-white sm:text-5xl">
              {event.name}
            </h2>
          </div>

          <div className="mt-14 grid items-start gap-12 lg:grid-cols-12">
            <div className="relative rounded-3xl border border-gold/25 bg-charcoal/90 p-8 lg:col-span-5">
              <OrnateCorners />
              <span className="text-[10px] font-semibold uppercase tracking-[0.28em] text-gold">
                Editorial Chronicle
              </span>
              <p className="mt-4 whitespace-pre-line text-sm leading-loose text-silver sm:text-base">
                {event.about_content || event.description}
              </p>

              {event.entry_instructions && (
                <div className="mt-8 border-t border-gold/20 pt-6">
                  <h3 className="font-display text-xs font-semibold uppercase tracking-[0.22em] text-gold-light">
                    Gate Admission Protocol
                  </h3>
                  <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-silver-muted">
                    {event.entry_instructions}
                  </p>
                </div>
              )}
            </div>

            <div id="highlights" className="grid gap-5 sm:grid-cols-2 lg:col-span-7">
              {event.highlights.map((h, i) => {
                const Icon = iconMap[h.icon] || Sparkles;
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.45, delay: i * 0.08 }}
                    className="group relative rounded-2xl border border-white/10 bg-gradient-to-b from-slatePanel/90 to-obsidian p-6 transition hover:border-gold/50"
                  >
                    <OrnateCorners />
                    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-gold-light transition group-hover:bg-gold group-hover:text-obsidian">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-5 font-display text-base font-semibold uppercase tracking-[0.08em] text-white">
                      {h.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-silver-muted">
                      {h.description}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4. CHAPTER III — PASS CATEGORIES & AVAILABILITY */}
      <section
        id="passes"
        className="relative border-y border-gold/20 bg-gradient-to-b from-charcoal via-obsidian to-charcoal py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <CrestDivider label="CHAPTER II • ADMISSION TIERS" />
            <h2 className="mt-5 font-display text-3xl font-bold uppercase tracking-[0.08em] text-white sm:text-5xl">
              Passes &amp; Hospitality
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm text-silver-muted sm:text-base">
              Choose your guest count and connect directly with our booking desk.
              Every confirmed seat receives its own unique encrypted QR pass.
            </p>
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => setEnquiryState({ open: true, quantity: 1 })}
                className="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-obsidian/80 px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-white/10"
              >
                <ClipboardEdit className="h-4 w-4 text-gold" />
                Enquire About Passes (Request Callback)
              </button>
            </div>
          </div>

          <div className="mt-14 grid gap-7 md:grid-cols-2 lg:grid-cols-3">
            {event.ticket_categories.map((cat, idx) => {
              const badge = getAvailabilityBadge(cat);
              const qty = quantities[cat.id] ?? 1;
              const isPremiumTier = [
                "4-pax",
                "6-pax",
                "10-pax",
                "20-pax",
              ].includes(cat.slug);

              return (
                <motion.div
                  key={cat.id}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: idx * 0.05 }}
                  className={`relative flex flex-col justify-between rounded-2xl border p-7 transition ${
                    isPremiumTier
                      ? "border-gold/55 bg-gradient-to-b from-[#17151F] via-[#0F1016] to-obsidian shadow-[0_0_40px_rgba(212,175,55,0.08)]"
                      : "border-white/15 bg-charcoal/90 hover:border-gold/35"
                  }`}
                >
                  <OrnateCorners />

                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-gold">
                          {isPremiumTier ? "Signature Pass" : "Festival Pass"}
                        </span>
                        <h3 className="mt-1 font-display text-2xl font-bold uppercase tracking-wider text-white">
                          {cat.name}
                        </h3>
                      </div>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <p className="mt-4 font-display text-3xl font-bold text-gold-light">
                      {formatCurrency(cat.price, cat.currency)}
                    </p>

                    {cat.description && (
                      <p className="mt-3 text-sm leading-relaxed text-silver-muted">
                        {cat.description}
                      </p>
                    )}

                    {cat.benefits.length > 0 && (
                      <ul className="mt-6 space-y-2.5 border-t border-gold/15 pt-5">
                        {cat.benefits.map((benefit, bIdx) => (
                          <li
                            key={bIdx}
                            className="flex items-start gap-2.5 text-sm text-silver"
                          >
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                            <span>{benefit}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="mt-8 space-y-3 border-t border-gold/15 pt-5">
                    {badge.bookable ? (
                      <>
                        <div className="flex items-center justify-between rounded-full border border-white/10 bg-obsidian/85 px-4 py-2">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-silver-muted">
                            Guests
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setQty(cat.id, -1, cat.remaining_quantity)
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-gold/30 text-gold-light hover:bg-gold/15"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-5 text-center text-sm font-bold text-white">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setQty(cat.id, 1, cat.remaining_quantity)
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-gold/30 text-gold-light hover:bg-gold/15"
                              aria-label="Increase quantity"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setBookNowState({
                              open: true,
                              categoryId: cat.id,
                              quantity: qty,
                            })
                          }
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-4 py-3 text-xs font-bold uppercase tracking-[0.16em] text-obsidian shadow-[0_0_24px_rgba(226,232,240,0.18)] transition hover:brightness-105"
                        >
                          <QrCode className="h-4 w-4" />
                          Book Now — Pay via QR
                        </button>

                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPickerState({
                                mode: "whatsapp",
                                categoryName: cat.name,
                                quantity: qty,
                              })
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/5 px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-white transition hover:bg-white/10"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPickerState({
                                mode: "call",
                                categoryName: cat.name,
                                quantity: qty,
                              })
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-gold/40 bg-obsidian px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-gold-light transition hover:bg-gold/15"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            Call to Book
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setEnquiryState({
                              open: true,
                              categoryId: cat.id,
                              quantity: qty,
                            })
                          }
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-silver transition hover:border-white/40 hover:text-white"
                        >
                          <ClipboardEdit className="h-3.5 w-3.5 text-gold" />
                          Enquire About This Pass
                        </button>

                        {phoneList.length > 1 && (
                          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-1 text-[10px] text-silver-muted">
                            {phoneList.map((ph, pIdx) => (
                              <a
                                key={ph}
                                href={buildWhatsAppBookingUrl(
                                  whatsappList[pIdx] || ph,
                                  event.name,
                                  cat.name,
                                  qty
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono hover:text-white"
                                title={`WhatsApp ${formatDisplayPhone(ph)}`}
                              >
                                {formatDisplayPhone(ph)}
                              </a>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <a
                        href="#contact"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-silver-muted hover:text-white"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Contact Organizer
                      </a>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>

          <div className="mt-10 mx-auto max-w-5xl rounded-2xl border border-gold/25 bg-obsidian/85 p-5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
              Beverage &amp; Table Policy
            </p>
            <div className="mt-3 grid gap-2 text-xs text-silver sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <span className="block text-[10px] uppercase tracking-widest text-silver-muted">All Beers</span>
                <span className="mt-0.5 block font-semibold text-white">500ml</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <span className="block text-[10px] uppercase tracking-widest text-silver-muted">Whiskey Bottles</span>
                <span className="mt-0.5 block font-semibold text-white">Royal Stag / Blends Pride</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <span className="block text-[10px] uppercase tracking-widest text-silver-muted">Premium Whiskey Bottles</span>
                <span className="mt-0.5 block font-semibold text-white">Ballantine&rsquo;s / Jameson / Black Dog / Teacher&rsquo;s</span>
              </div>
              <div className="rounded-xl border border-gold/30 bg-white/[0.04] px-3 py-2.5">
                <span className="block text-[10px] uppercase tracking-widest text-gold">Tables</span>
                <span className="mt-0.5 block font-semibold text-white">First come, first serve</span>
              </div>
            </div>
            <p className="mt-3 text-xs text-silver-muted">
              For pass reservations contact{" "}
              <span className="font-mono text-silver">6301524134</span>,{" "}
              <span className="font-mono text-silver">6304135338</span>,{" "}
              <span className="font-mono text-silver">6304442542</span>.
            </p>
          </div>

          {/* Scan & Pay UPI QR Section */}
          <div
            id="book-now"
            className="relative mx-auto mt-12 max-w-5xl rounded-3xl border border-silver-chrome/35 bg-obsidian/90 p-6 shadow-2xl sm:p-10"
          >
            <OrnateCorners />
            <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
              <div className="order-2 flex min-w-0 flex-col items-center md:order-1 md:col-span-5">
                <div className="w-full max-w-[260px] overflow-hidden rounded-2xl border border-white/20 bg-white shadow-[0_0_35px_rgba(255,255,255,0.12)]">
                  <img
                    src="/images/upi-payment-qr.jpg"
                    alt="ICICI Bank Scan and Pay QR — Adhikari Infra and Hospitality"
                    className="h-auto w-full object-contain"
                  />
                </div>
                <p className="mt-3 max-w-full break-all text-center font-mono text-[11px] text-silver-muted">
                  ADHIKARIINFRAANDHOSPITALITY.eazypay@icici
                </p>
              </div>

              <div className="order-1 min-w-0 space-y-5 md:order-2 md:col-span-7">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-gold">
                    Direct UPI Payment &amp; WhatsApp Ticketing
                  </span>
                  <h3 className="mt-1.5 font-display text-2xl font-bold uppercase tracking-wider text-white sm:text-3xl">
                    Book Now via UPI QR
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-silver-muted">
                    Pay directly to <strong className="text-white">ADHIKARI INFRA AND HOSPITALITY</strong> using the official ICICI Bank QR code, then send your payment screenshot on WhatsApp to{" "}
                    <span className="font-mono font-semibold text-white">+91 63041 35338</span>. Our team will verify and send your QR entry tickets on WhatsApp.
                  </p>
                </div>

                <div className="grid gap-3 text-xs text-silver sm:grid-cols-3">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <span className="block font-mono text-[10px] uppercase tracking-widest text-gold">
                      Step 01
                    </span>
                    <p className="mt-1 font-semibold text-white">Scan &amp; Pay QR</p>
                    <p className="mt-1 text-silver-muted">
                      Pay pass total using GPay, PhonePe, Paytm, iMobile or BHIM.
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <span className="block font-mono text-[10px] uppercase tracking-widest text-gold">
                      Step 02
                    </span>
                    <p className="mt-1 font-semibold text-white">Send on WhatsApp</p>
                    <p className="mt-1 text-silver-muted">
                      Share your payment screenshot to +91 63041 35338.
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <span className="block font-mono text-[10px] uppercase tracking-widest text-gold">
                      Step 03
                    </span>
                    <p className="mt-1 font-semibold text-white">Get QR Passes</p>
                    <p className="mt-1 text-silver-muted">
                      Receive your verified entry QR passes directly on WhatsApp.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setBookNowState({ open: true, quantity: 1 })}
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-6 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-obsidian shadow-[0_0_24px_rgba(226,232,240,0.2)] transition hover:brightness-105"
                  >
                    <QrCode className="h-4 w-4" />
                    Select Pass &amp; Pay via QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookNowState({ open: true, quantity: 1 })}
                    className="inline-flex items-center gap-2 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.15em] text-emerald-200 transition hover:bg-emerald-500/25"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Enter UTR &amp; Send on WhatsApp (+91 63041 35338)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxImage({
                        url: "/images/utr-reference.jpg",
                        caption: "Example UTR Reference — Copy the 12-digit UTR number under Transfer Details (e.g. 466666874496)",
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-silver transition hover:border-gold/45 hover:text-white"
                  >
                    Where to Find UTR?
                  </button>
                </div>

                <div className="mt-4 rounded-2xl border-2 border-amber-400/75 bg-amber-500/15 p-4 text-center sm:text-left">
                  <p className="text-sm font-black uppercase tracking-wider text-amber-200 sm:text-base">
                    IF YOU DID NOT GET THE CONFIRMATION MAIL WITHIN 10 MINUTES, PLEASE GIVE US A CALL:
                  </p>
                  <p className="mt-1.5 font-mono text-base font-black tracking-wider text-white sm:text-lg">
                    <a href="tel:+916301524134" className="hover:underline">6301524134</a>{" "}
                    •{" "}
                    <a href="tel:+916304135338" className="hover:underline">6304135338</a>{" "}
                    •{" "}
                    <a href="tel:+916304442542" className="hover:underline">6304442542</a>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. CHAPTER IV — GALLERY */}
      {galleryImages.length > 0 && (
        <section id="gallery" className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <div className="text-center">
            <CrestDivider label="CHAPTER III • ATMOSPHERE" />
            <h2 className="mt-5 font-display text-3xl font-bold uppercase tracking-[0.08em] text-white sm:text-5xl">
              Stages &amp; Spaces
            </h2>
          </div>

          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {galleryImages.map((img) => {
              const resolved = resolveMediaUrl(img.image_url);
              return (
                <button
                  key={img.id}
                  type="button"
                  onClick={() =>
                    setLightboxImage({ url: resolved, caption: img.caption })
                  }
                  className="group relative overflow-hidden rounded-2xl border border-gold/25 bg-charcoal text-left transition hover:border-gold/60"
                >
                  <div className="aspect-[16/10] overflow-hidden">
                    <img
                      src={resolved}
                      alt={img.caption || event.name}
                      className="h-full w-full object-cover grayscale-[25%] contrast-[1.08] transition duration-700 group-hover:scale-105 group-hover:grayscale-0"
                    />
                  </div>
                  {img.caption && (
                    <div className="border-t border-gold/15 px-5 py-3.5 font-display text-xs uppercase tracking-[0.14em] text-silver">
                      {img.caption}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. CHAPTER V — VENUE & MAP */}
      <section
        id="venue"
        className="border-t border-gold/20 bg-charcoal/60 py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.26em] text-gold">
                The Sanctuary
              </span>
              <h2 className="mt-2 font-display text-3xl font-bold uppercase tracking-wider text-white">
                {event.venue_name}
              </h2>
              <p className="mt-4 text-base text-silver">{event.venue_address}</p>
              <p className="mt-1 text-sm text-silver-muted">{event.city}</p>

              {event.google_maps_url && (
                <a
                  href={event.google_maps_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-7 inline-flex items-center gap-2 rounded-full border border-gold/50 bg-gold/10 px-6 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-gold-light transition hover:bg-gold hover:text-obsidian"
                >
                  <MapPin className="h-4 w-4" />
                  Open in Google Maps
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            <div className="lg:col-span-7">
              <div className="relative overflow-hidden rounded-2xl border border-gold/30 bg-obsidian p-1.5">
                {event.google_maps_embed_url ? (
                  <iframe
                    title={`${event.venue_name} Map`}
                    src={event.google_maps_embed_url}
                    className="h-80 w-full rounded-xl border-0 grayscale-[25%] contrast-[1.05]"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                ) : (
                  <div className="flex h-72 flex-col items-center justify-center p-8 text-center text-silver-muted">
                    <MapPin className="h-10 w-10 text-gold" />
                    <p className="mt-3 font-medium text-white">
                      {event.venue_name}
                    </p>
                    <p className="mt-1 text-sm">{event.venue_address}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. FAQ */}
      {event.faqs.length > 0 && (
        <section id="faq" className="mx-auto max-w-4xl px-4 py-24 sm:px-6 lg:px-8">
          <div className="text-center">
            <CrestDivider label="GUEST GUIDE" />
            <h2 className="mt-5 font-display text-3xl font-bold uppercase tracking-[0.08em] text-white sm:text-4xl">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="mt-12 space-y-3.5">
            {event.faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="overflow-hidden rounded-2xl border border-gold/20 bg-charcoal/90"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between px-6 py-4 text-left"
                  >
                    <span className="font-display text-sm font-semibold tracking-wide text-white sm:text-base">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-gold transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-gold/15 px-6 py-4 text-sm leading-relaxed text-silver-muted">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 8. CLOSING CONCIERGE INVITATION */}
      <section
        id="contact"
        className="relative overflow-hidden border-t border-gold/25 bg-gradient-to-b from-charcoal to-[#030305] py-24"
      >
        <div className="pointer-events-none absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 rounded-full bg-gold/10 blur-[120px]" />
        <div className="relative z-10 mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <CrestDivider label="CONCIERGE RESERVATIONS" />
          <h2 className="mt-5 font-display text-3xl font-bold uppercase tracking-[0.08em] text-white sm:text-5xl">
            Reserve Your Place
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-silver-muted sm:text-base">
            Speak directly with {event.organizer_name} to lock in your passes.
            Once confirmed, your individual QR admission passes are issued and
            delivered to your WhatsApp and email.
          </p>

          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {phoneList.map((ph, idx) => {
              const waNum = whatsappList[idx] || ph;
              return (
                <div
                  key={ph}
                  className="relative rounded-2xl border border-gold/25 bg-obsidian/85 p-5 text-center"
                >
                  <OrnateCorners />
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-silver-muted">
                    Concierge Desk {idx + 1}
                  </p>
                  <p className="mt-2 font-mono text-base font-bold text-white">
                    {formatDisplayPhone(ph)}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <a
                      href={toTelHref(ph)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-gold/45 bg-charcoal px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-gold-light transition hover:bg-gold/15"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call
                    </a>
                    <a
                      href={buildWhatsAppBookingUrl(waNum, event.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-obsidian transition hover:brightness-105"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setEnquiryState({ open: true, quantity: 1 })}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-slate-300 via-white to-slate-200 px-6 py-3 text-xs font-bold uppercase tracking-[0.16em] text-obsidian transition hover:brightness-105"
            >
              <ClipboardEdit className="h-4 w-4" />
              Enquire About Passes
            </button>
            <a
              href={`mailto:${event.organizer_email}?subject=${encodeURIComponent(
                `Ticket Inquiry — ${event.name}`
              )}`}
              className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/5 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:border-gold/45"
            >
              <Mail className="h-4 w-4 text-gold" />
              {event.organizer_email}
            </a>
          </div>
        </div>
      </section>

      <ConciergePickerModal
        mode={pickerState?.mode || null}
        onClose={() => setPickerState(null)}
        eventName={event.name}
        phoneNumbersRaw={event.organizer_phone}
        whatsappNumbersRaw={event.organizer_whatsapp}
        categoryName={pickerState?.categoryName}
        quantity={pickerState?.quantity}
      />

      <PassEnquiryModal
        open={enquiryState.open}
        onClose={() => setEnquiryState({ open: false })}
        eventId={event.id}
        eventName={event.name}
        categories={event.ticket_categories}
        initialCategoryId={enquiryState.categoryId}
        initialQuantity={enquiryState.quantity}
      />

      <BookNowModal
        open={bookNowState.open}
        onClose={() => setBookNowState({ open: false })}
        eventId={event.id}
        eventName={event.name}
        categories={event.ticket_categories}
        initialCategoryId={bookNowState.categoryId}
        initialQuantity={bookNowState.quantity}
      />

      {/* Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-4 backdrop-blur"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-4xl overflow-hidden rounded-2xl border border-gold/35 bg-charcoal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute right-3 top-3 rounded-full border border-gold/40 bg-black/80 p-2 text-gold-light hover:bg-black"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.caption || "Gallery image"}
              className="max-h-[80vh] w-full object-contain"
            />
            {lightboxImage.caption && (
              <p className="border-t border-gold/20 px-5 py-3 font-display text-xs uppercase tracking-widest text-gold-light">
                {lightboxImage.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
