import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { fetchActiveEvent } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function CancellationPolicyPage() {
  const event = await fetchActiveEvent();

  return (
    <div className="flex min-h-screen flex-col bg-obsidian">
      <Navbar
        eventName={event?.name}
        organizerPhone={event?.organizer_phone}
        organizerWhatsapp={event?.organizer_whatsapp}
      />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-xs font-medium text-silver-muted hover:text-gold"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Event
        </Link>
        <div className="rounded-3xl border border-white/10 bg-charcoal p-8 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">
            Booking Policy
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-white">
            Cancellation &amp; Refund Policy
          </h1>
          <div className="mt-6 whitespace-pre-line text-sm leading-relaxed text-silver">
            {event?.cancellation_policy ||
              "Cancellations and refunds are handled manually through our organizer desk. Once a booking is cancelled or refunded, all associated QR passes are immediately invalidated."}
          </div>
        </div>
      </main>
      <Footer
        organizerName={event?.organizer_name}
        organizerPhone={event?.organizer_phone}
        organizerEmail={event?.organizer_email}
      />
    </div>
  );
}
