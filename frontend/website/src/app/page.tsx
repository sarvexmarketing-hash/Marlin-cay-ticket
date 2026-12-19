import { EventExperience } from "@/components/EventExperience";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { fetchActiveEvent } from "@/lib/api";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const event = await fetchActiveEvent();

  if (!event) {
    return (
      <div className="flex min-h-screen flex-col bg-obsidian text-white">
        <Navbar />
        <main className="flex flex-1 flex-col items-center justify-center px-4 text-center">
          <div className="max-w-lg rounded-2xl border border-white/10 bg-charcoal p-10">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">
              Marlin Cay Events
            </p>
            <h1 className="mt-3 font-display text-3xl font-bold text-white">
              Upcoming Experiences Coming Soon
            </h1>
            <p className="mt-3 text-sm text-silver-muted">
              No active public event is currently published. If you already hold
              a pass, you can still verify its authenticity below.
            </p>
            <Link
              href="/verify"
              className="mt-6 inline-flex rounded-xl bg-gold px-5 py-3 text-sm font-semibold text-obsidian"
            >
              Verify a Ticket ID
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-obsidian">
      <Navbar
        eventName={event.name}
        organizerPhone={event.organizer_phone}
        organizerWhatsapp={event.organizer_whatsapp}
      />
      <EventExperience event={event} />
      <Footer
        organizerName={event.organizer_name}
        organizerPhone={event.organizer_phone}
        organizerEmail={event.organizer_email}
        venueAddress={`${event.venue_address}, ${event.city}`}
      />
    </div>
  );
}
