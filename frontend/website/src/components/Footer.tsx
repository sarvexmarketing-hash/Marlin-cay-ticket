import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { CrestDivider } from "@/components/Ornament";
import { formatDisplayPhone, parsePhoneNumbers, toTelHref } from "@/lib/api";

interface FooterProps {
  organizerName?: string;
  organizerPhone?: string;
  organizerEmail?: string;
  venueAddress?: string;
}

export function Footer({
  organizerName = "Marlin Cay Hospitality & Events",
  organizerPhone = "+916304442542, +916301524134, +916304135338",
  organizerEmail = "concierge@marlincay.example.com",
  venueAddress = "Bheemili Beach Rd, opposite Erramatti Dibbalu, Nerellavalasa Rural, Andhra Pradesh 531163",
}: FooterProps) {
  const phones = parsePhoneNumbers(organizerPhone);
  return (
    <footer className="relative border-t border-gold/25 bg-[#030305] text-silver-muted">
      <div className="mx-auto max-w-7xl px-4 pb-12 pt-16 sm:px-6 lg:px-8">
        <div className="mb-12">
          <CrestDivider label="LIVE TODAY • LOVE TOMORROW • UNITE FOREVER" />
        </div>

        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-3.5">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-silver-chrome/50 bg-white">
                <img
                  src="/images/marlin-cay-logo.png"
                  alt="Marlin Cay Logo"
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <p className="font-display text-lg font-semibold tracking-[0.12em] text-white">
                  {organizerName}
                </p>
                <p className="text-[10px] uppercase tracking-[0.26em] text-gold">
                  Official Festival &amp; Concierge Portal
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-silver-muted">
              Every reservation is personally curated by our concierge booking
              desk. Once confirmed, each guest receives an individual encrypted
              QR admission pass delivered via WhatsApp and email.
            </p>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-light">
              Navigation
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link href="/#passes" className="transition hover:text-gold-light">
                  Pass Categories
                </Link>
              </li>
              <li>
                <Link href="/verify" className="transition hover:text-gold-light">
                  Verify Your Ticket
                </Link>
              </li>
              <li>
                <Link href="/terms" className="transition hover:text-gold-light">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link
                  href="/cancellation-policy"
                  className="transition hover:text-gold-light"
                >
                  Cancellation Policy
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="transition hover:text-gold-light">
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-light">
              Concierge Desk
            </h3>
            <ul className="mt-4 space-y-3 text-sm">
              {phones.map((ph) => (
                <li key={ph} className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                  <a href={toTelHref(ph)} className="hover:text-white">
                    {formatDisplayPhone(ph)}
                  </a>
                </li>
              ))}
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                <a href={`mailto:${organizerEmail}`} className="hover:text-white">
                  {organizerEmail}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                <span>{venueAddress}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-silver-muted/70 sm:flex-row">
          <p>
            © {new Date().getFullYear()} {organizerName}. All rights reserved.
          </p>
          <p>Encrypted single-use QR entry verified at venue gates.</p>
        </div>
      </div>
    </footer>
  );
}
