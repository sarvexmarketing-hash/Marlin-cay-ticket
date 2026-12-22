import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { fetchActiveEvent } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function TermsPage() {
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
            Legal &amp; Admission Guidelines
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-white">
            Terms &amp; Conditions
          </h1>
          <div className="mt-6 whitespace-pre-line text-sm leading-relaxed text-silver">
            {event?.terms_and_conditions ||
              "1. A valid event pass is mandatory for entry. Each pass is valid only for the specified package and number of guests.\n2. Passes are non-refundable for voluntary cancellations and no-shows, subject to applicable law.\n3. Management reserves the right to refuse entry or remove guests for misconduct, intoxication or inappropriate behaviour.\n4. Outside food, beverages, weapons and illegal substances are strictly prohibited.\n5. All guests are subject to security checks and must follow venue safety regulations.\n6. Management shall not be responsible for the loss or theft of personal belongings, except where legally liable.\n7. Guests shall be held responsible for any damage caused to venue property through negligence or misconduct.\n8. Alcohol service is strictly subject to applicable excise regulations and permitted timings.\n9. Management reserves the right to modify event timings or artist line-up due to unforeseen circumstances, subject to applicable consumer rights.\n10. The event is subject to statutory permissions and government regulations.\n\nDRINK RESPONSIBLY | DO NOT DRINK & DRIVE"}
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
