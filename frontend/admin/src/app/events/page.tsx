"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Archive,
  Bell,
  CheckCircle2,
  Edit3,
  Globe,
  ImagePlus,
  Lock,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch, formatCurrency, resolveBackendMedia } from "@/lib/api";

interface TicketCategory {
  id: string;
  event_id: string;
  name: string;
  slug: string;
  price: string;
  currency: string;
  description?: string | null;
  benefits: string[];
  total_allocated: number;
  issued_quantity: number;
  remaining_quantity: number;
  status: string;
  sort_order: number;
}

interface EventAnnouncement {
  id: string;
  title: string;
  content: string;
  is_active: boolean;
}

interface EventImage {
  id: string;
  image_url: string;
  caption?: string | null;
  image_type: string;
}

interface EventItem {
  id: string;
  slug: string;
  name: string;
  subtitle?: string | null;
  description: string;
  about_content?: string | null;
  event_date: string;
  start_time: string;
  end_time: string;
  venue_name: string;
  venue_address: string;
  city: string;
  google_maps_url?: string | null;
  google_maps_embed_url?: string | null;
  banner_url?: string | null;
  organizer_name: string;
  organizer_phone: string;
  organizer_whatsapp: string;
  organizer_email: string;
  total_capacity: number;
  status: string;
  terms_and_conditions?: string | null;
  cancellation_policy?: string | null;
  privacy_policy?: string | null;
  entry_instructions?: string | null;
  ticket_categories: TicketCategory[];
  announcements: EventAnnouncement[];
  images: EventImage[];
}

export default function EventsManagementPage() {
  const { hasPermission } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // Modals
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [showCatModal, setShowCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState<TicketCategory | null>(null);
  const [annTitle, setAnnTitle] = useState("");
  const [annContent, setAnnContent] = useState("");

  // Event form state
  const [evForm, setEvForm] = useState({
    name: "",
    subtitle: "",
    description: "",
    about_content: "",
    event_date: "",
    start_time: "18:30",
    end_time: "23:30",
    venue_name: "",
    venue_address: "",
    city: "",
    google_maps_url: "",
    google_maps_embed_url: "",
    organizer_name: "",
    organizer_phone: "",
    organizer_whatsapp: "",
    organizer_email: "",
    total_capacity: 500,
    terms_and_conditions: "",
    cancellation_policy: "",
    privacy_policy: "",
    entry_instructions: "",
  });

  // Category form state
  const [catForm, setCatForm] = useState({
    name: "",
    price: "999",
    total_allocated: 100,
    description: "",
    benefitsText: "",
    status: "active",
    sort_order: 1,
  });

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<EventItem[]>("/events");
      setEvents(data);
      if (data.length > 0 && (!selectedId || !data.some((e) => e.id === selectedId))) {
        setSelectedId(data[0].id);
      }
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Failed to load events" });
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const currentEvent = events.find((e) => e.id === selectedId) || null;

  const openCreateEvent = () => {
    setEditingEvent(null);
    setEvForm({
      name: "",
      subtitle: "",
      description: "",
      about_content: "",
      event_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      start_time: "19:00",
      end_time: "23:30",
      venue_name: "",
      venue_address: "",
      city: "",
      google_maps_url: "",
      google_maps_embed_url: "",
      organizer_name: "Marlin Cay Events",
      organizer_phone: "+919820012345",
      organizer_whatsapp: "+919820012345",
      organizer_email: "concierge@marlincay.example.com",
      total_capacity: 500,
      terms_and_conditions: "",
      cancellation_policy: "",
      privacy_policy: "",
      entry_instructions: "",
    });
    setShowEventModal(true);
  };

  const openEditEvent = (ev: EventItem) => {
    setEditingEvent(ev);
    setEvForm({
      name: ev.name,
      subtitle: ev.subtitle || "",
      description: ev.description,
      about_content: ev.about_content || "",
      event_date: ev.event_date,
      start_time: ev.start_time.slice(0, 5),
      end_time: ev.end_time.slice(0, 5),
      venue_name: ev.venue_name,
      venue_address: ev.venue_address,
      city: ev.city,
      google_maps_url: ev.google_maps_url || "",
      google_maps_embed_url: ev.google_maps_embed_url || "",
      organizer_name: ev.organizer_name,
      organizer_phone: ev.organizer_phone,
      organizer_whatsapp: ev.organizer_whatsapp,
      organizer_email: ev.organizer_email,
      total_capacity: ev.total_capacity,
      terms_and_conditions: ev.terms_and_conditions || "",
      cancellation_policy: ev.cancellation_policy || "",
      privacy_policy: ev.privacy_policy || "",
      entry_instructions: ev.entry_instructions || "",
    });
    setShowEventModal(true);
  };

  const handleSaveEvent = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...evForm,
        start_time: `${evForm.start_time}:00`,
        end_time: `${evForm.end_time}:00`,
        total_capacity: Number(evForm.total_capacity),
      };
      if (editingEvent) {
        await apiFetch(`/events/${editingEvent.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "ok", msg: "Event details updated." });
      } else {
        const created = await apiFetch<EventItem>("/events", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSelectedId(created.id);
        setFeedback({ type: "ok", msg: "Event created as draft." });
      }
      setShowEventModal(false);
      await loadEvents();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Failed to save event" });
    }
  };

  const transitionEvent = async (action: "publish" | "unpublish" | "close-issuance" | "archive") => {
    if (!currentEvent) return;
    try {
      await apiFetch(`/events/${currentEvent.id}/${action}`, { method: "POST" });
      setFeedback({ type: "ok", msg: `Event status updated (${action}).` });
      await loadEvents();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Action failed" });
    }
  };

  const handleUploadImage = async (file: File | undefined, imageType: "banner" | "gallery") => {
    if (!file || !currentEvent) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("image_type", imageType);
    fd.append("caption", file.name.replace(/\.[^.]+$/, ""));
    try {
      await apiFetch(`/events/${currentEvent.id}/upload-image`, {
        method: "POST",
        body: fd,
      });
      setFeedback({ type: "ok", msg: `Uploaded ${imageType} image.` });
      await loadEvents();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Upload failed" });
    }
  };

  const openCategoryModal = (cat?: TicketCategory) => {
    if (cat) {
      setEditingCat(cat);
      setCatForm({
        name: cat.name,
        price: String(cat.price),
        total_allocated: cat.total_allocated,
        description: cat.description || "",
        benefitsText: cat.benefits.join("\n"),
        status: cat.status,
        sort_order: cat.sort_order,
      });
    } else {
      setEditingCat(null);
      setCatForm({
        name: "",
        price: "999",
        total_allocated: 100,
        description: "",
        benefitsText: "",
        status: "active",
        sort_order: (currentEvent?.ticket_categories.length || 0) + 1,
      });
    }
    setShowCatModal(true);
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentEvent) return;
    const benefits = catForm.benefitsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = {
      name: catForm.name,
      price: catForm.price,
      total_allocated: Number(catForm.total_allocated),
      description: catForm.description || null,
      benefits,
      status: catForm.status,
      sort_order: Number(catForm.sort_order),
    };
    try {
      if (editingCat) {
        await apiFetch(`/categories/${editingCat.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "ok", msg: "Ticket category updated." });
      } else {
        await apiFetch(`/events/${currentEvent.id}/categories`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "ok", msg: "Ticket category created." });
      }
      setShowCatModal(false);
      await loadEvents();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Failed to save category" });
    }
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentEvent || !annTitle.trim() || !annContent.trim()) return;
    try {
      await apiFetch(`/events/${currentEvent.id}/announcements`, {
        method: "POST",
        body: JSON.stringify({ title: annTitle, content: annContent, is_active: true }),
      });
      setAnnTitle("");
      setAnnContent("");
      setFeedback({ type: "ok", msg: "Announcement published." });
      await loadEvents();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Failed to post announcement" });
    }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Events &amp; Ticket Categories
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Configure event details, media banners, inventory tiers, and announcements.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {events.length > 0 && (
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium dark:border-white/10 dark:bg-[#121620] dark:text-white"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.status})
                  </option>
                ))}
              </select>
            )}
            {hasPermission("events:write") && (
              <button
                type="button"
                onClick={openCreateEvent}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-brand-500/90"
              >
                <Plus className="h-4 w-4" />
                Create Event
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                : "border-rose-500/30 bg-rose-500/10 text-rose-500"
            }`}
          >
            <span>{feedback.msg}</span>
            <button type="button" onClick={() => setFeedback(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#121620]" />
        ) : currentEvent ? (
          <>
            {/* Event Summary & Lifecycle Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                <div>
                  <div className="flex items-center gap-3">
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                      {currentEvent.name}
                    </h3>
                    <span className="rounded-full bg-brand-500/15 px-3 py-1 text-xs font-semibold uppercase text-brand-600 dark:text-brand-500">
                      {currentEvent.status.replace("_", " ")}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {currentEvent.event_date} • {currentEvent.start_time.slice(0, 5)} –{" "}
                    {currentEvent.end_time.slice(0, 5)} • {currentEvent.venue_name}, {currentEvent.city}
                  </p>
                  <p className="mt-3 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
                    {currentEvent.description}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {hasPermission("events:write") && (
                    <button
                      type="button"
                      onClick={() => openEditEvent(currentEvent)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/5"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit Details
                    </button>
                  )}
                  {hasPermission("events:publish") && (
                    <>
                      {currentEvent.status !== "published" && (
                        <button
                          type="button"
                          onClick={() => transitionEvent("publish")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/25"
                        >
                          <Globe className="h-3.5 w-3.5" /> Publish
                        </button>
                      )}
                      {currentEvent.status === "published" && (
                        <button
                          type="button"
                          onClick={() => transitionEvent("unpublish")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-500/15 px-3.5 py-2 text-xs font-semibold text-slate-400"
                        >
                          Unpublish
                        </button>
                      )}
                      {currentEvent.status !== "issuance_closed" && (
                        <button
                          type="button"
                          onClick={() => transitionEvent("close-issuance")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-500"
                        >
                          <Lock className="h-3.5 w-3.5" /> Close Issuance
                        </button>
                      )}
                      {currentEvent.status !== "archived" && (
                        <button
                          type="button"
                          onClick={() => transitionEvent("archive")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-500"
                        >
                          <Archive className="h-3.5 w-3.5" /> Archive
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Media Upload Bar */}
              {hasPermission("events:write") && (
                <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-slate-200 pt-5 dark:border-white/10">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/5">
                    <ImagePlus className="h-4 w-4 text-brand-500" />
                    Upload Banner Image
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleUploadImage(e.target.files?.[0], "banner")}
                    />
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/5">
                    <ImagePlus className="h-4 w-4 text-brand-500" />
                    Add Gallery Photo
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleUploadImage(e.target.files?.[0], "gallery")}
                    />
                  </label>
                  <span className="text-xs text-slate-500">
                    Gallery items: {currentEvent.images.length}
                  </span>
                </div>
              )}

              {currentEvent.images.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-3">
                  {currentEvent.images.map((img) => (
                    <div
                      key={img.id}
                      className="relative h-20 w-32 overflow-hidden rounded-xl border border-white/10"
                    >
                      <img
                        src={resolveBackendMedia(img.image_url)}
                        alt={img.caption || "Event asset"}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-white">
                        {img.image_type}
                      </span>
                      {hasPermission("events:write") && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/events/${currentEvent.id}/images/${img.id}`, {
                              method: "DELETE",
                            });
                            setFeedback({ type: "ok", msg: "Image deleted." });
                            await loadEvents();
                          }}
                          className="absolute right-1 top-1 rounded bg-black/75 p-1 text-rose-400 hover:text-rose-300"
                          title="Delete Image"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ticket Categories Table */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Ticket Categories &amp; Inventory
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Event Total Capacity: {currentEvent.total_capacity}
                  </p>
                </div>
                {hasPermission("categories:write") && (
                  <button
                    type="button"
                    onClick={() => openCategoryModal()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-3.5 py-2 text-xs font-semibold text-slate-950"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Category
                  </button>
                )}
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-white/10 dark:text-slate-400">
                      <th className="py-3 pr-4">Category</th>
                      <th className="py-3 pr-4">Price</th>
                      <th className="py-3 pr-4">Allocated</th>
                      <th className="py-3 pr-4">Issued</th>
                      <th className="py-3 pr-4">Remaining</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                    {currentEvent.ticket_categories.map((cat) => (
                      <tr key={cat.id}>
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-slate-900 dark:text-white">{cat.name}</p>
                          <p className="text-xs text-slate-500">{cat.benefits.slice(0, 2).join(" • ")}</p>
                        </td>
                        <td className="py-3 pr-4 font-semibold">{formatCurrency(cat.price)}</td>
                        <td className="py-3 pr-4">{cat.total_allocated}</td>
                        <td className="py-3 pr-4">{cat.issued_quantity}</td>
                        <td className="py-3 pr-4 font-semibold text-emerald-500">{cat.remaining_quantity}</td>
                        <td className="py-3 pr-4">
                          <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-xs capitalize">
                            {cat.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          {hasPermission("categories:write") && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openCategoryModal(cat)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/5"
                              >
                                Edit
                              </button>
                              {cat.issued_quantity === 0 && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiFetch(`/categories/${cat.id}`, { method: "DELETE" });
                                    setFeedback({ type: "ok", msg: `Category ${cat.name} removed.` });
                                    await loadEvents();
                                  }}
                                  className="rounded-lg border border-rose-500/30 px-2 py-1 text-xs text-rose-400 hover:bg-rose-500/10"
                                  title="Delete empty category"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Event Announcements */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-[#121620]">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Bell className="h-4 w-4 text-brand-500" />
                Public Event Announcements
              </h3>
              <div className="mt-4 grid gap-6 lg:grid-cols-2">
                <div className="space-y-3">
                  {currentEvent.announcements.length === 0 ? (
                    <p className="text-xs text-slate-500">No announcements published yet.</p>
                  ) : (
                    currentEvent.announcements.map((ann) => (
                      <div
                        key={ann.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-white/10"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {ann.title}
                          </p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {ann.content}
                          </p>
                        </div>
                        {hasPermission("events:write") && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(
                                `/events/${currentEvent.id}/announcements/${ann.id}`,
                                { method: "DELETE" }
                              );
                              await loadEvents();
                            }}
                            className="text-rose-400 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {hasPermission("events:write") && (
                  <form onSubmit={handleCreateAnnouncement} className="space-y-3">
                    <input
                      type="text"
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      placeholder="Announcement title"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10] dark:text-white"
                      required
                    />
                    <textarea
                      value={annContent}
                      onChange={(e) => setAnnContent(e.target.value)}
                      placeholder="Announcement message shown on public homepage..."
                      rows={3}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10] dark:text-white"
                      required
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-semibold text-slate-950"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Publish Announcement
                    </button>
                  </form>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>

      {/* Create/Edit Event Modal */}
      {showEventModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-white p-6 dark:bg-[#121620]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editingEvent ? "Edit Event" : "Create New Event"}
              </h3>
              <button type="button" onClick={() => setShowEventModal(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEvent} className="mt-4 grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Event Name"
                value={evForm.name}
                onChange={(e) => setEvForm({ ...evForm, name: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                placeholder="Subtitle"
                value={evForm.subtitle}
                onChange={(e) => setEvForm({ ...evForm, subtitle: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <textarea
                required
                rows={3}
                placeholder="Short Event Description"
                value={evForm.description}
                onChange={(e) => setEvForm({ ...evForm, description: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                type="date"
                required
                value={evForm.event_date}
                onChange={(e) => setEvForm({ ...evForm, event_date: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                type="number"
                min={1}
                required
                placeholder="Total Capacity"
                value={evForm.total_capacity}
                onChange={(e) => setEvForm({ ...evForm, total_capacity: Number(e.target.value) })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                type="time"
                required
                value={evForm.start_time}
                onChange={(e) => setEvForm({ ...evForm, start_time: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                type="time"
                required
                value={evForm.end_time}
                onChange={(e) => setEvForm({ ...evForm, end_time: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                required
                placeholder="Venue Name"
                value={evForm.venue_name}
                onChange={(e) => setEvForm({ ...evForm, venue_name: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                required
                placeholder="City"
                value={evForm.city}
                onChange={(e) => setEvForm({ ...evForm, city: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                required
                placeholder="Venue Full Address"
                value={evForm.venue_address}
                onChange={(e) => setEvForm({ ...evForm, venue_address: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                placeholder="Google Maps Link"
                value={evForm.google_maps_url}
                onChange={(e) => setEvForm({ ...evForm, google_maps_url: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                placeholder="Google Maps Embed URL"
                value={evForm.google_maps_embed_url}
                onChange={(e) => setEvForm({ ...evForm, google_maps_embed_url: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                required
                placeholder="Organizer Name"
                value={evForm.organizer_name}
                onChange={(e) => setEvForm({ ...evForm, organizer_name: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                required
                type="email"
                placeholder="Organizer Email"
                value={evForm.organizer_email}
                onChange={(e) => setEvForm({ ...evForm, organizer_email: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                required
                placeholder="Organizer Phone (+91...)"
                value={evForm.organizer_phone}
                onChange={(e) => setEvForm({ ...evForm, organizer_phone: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                required
                placeholder="Organizer WhatsApp (+91...)"
                value={evForm.organizer_whatsapp}
                onChange={(e) => setEvForm({ ...evForm, organizer_whatsapp: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <textarea
                rows={2}
                placeholder="Entry Instructions (displayed on site & PDF tickets)"
                value={evForm.entry_instructions}
                onChange={(e) => setEvForm({ ...evForm, entry_instructions: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <textarea
                rows={2}
                placeholder="Terms & Conditions"
                value={evForm.terms_and_conditions}
                onChange={(e) => setEvForm({ ...evForm, terms_and_conditions: e.target.value })}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <textarea
                rows={2}
                placeholder="Cancellation Policy"
                value={evForm.cancellation_policy}
                onChange={(e) => setEvForm({ ...evForm, cancellation_policy: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <textarea
                rows={2}
                placeholder="Privacy Policy"
                value={evForm.privacy_policy}
                onChange={(e) => setEvForm({ ...evForm, privacy_policy: e.target.value })}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEventModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm dark:border-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-brand-500 px-5 py-2 text-sm font-semibold text-slate-950"
                >
                  Save Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create/Edit Category Modal */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-white p-6 dark:bg-[#121620]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editingCat ? `Edit ${editingCat.name}` : "Add Ticket Category"}
              </h3>
              <button type="button" onClick={() => setShowCatModal(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="mt-4 space-y-3">
              <input
                required
                placeholder="Category Name (e.g. VIP, Couple, Early Bird)"
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Price"
                  value={catForm.price}
                  onChange={(e) => setCatForm({ ...catForm, price: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                />
                <input
                  required
                  type="number"
                  min={0}
                  placeholder="Allocated Quantity"
                  value={catForm.total_allocated}
                  onChange={(e) =>
                    setCatForm({ ...catForm, total_allocated: Number(e.target.value) })
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={catForm.status}
                  onChange={(e) => setCatForm({ ...catForm, status: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="sold_out">Sold Out</option>
                  <option value="archived">Archived</option>
                </select>
                <input
                  type="number"
                  placeholder="Sort Order"
                  value={catForm.sort_order}
                  onChange={(e) => setCatForm({ ...catForm, sort_order: Number(e.target.value) })}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Description"
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <textarea
                rows={3}
                placeholder="Benefits (one per line)"
                value={catForm.benefitsText}
                onChange={(e) => setCatForm({ ...catForm, benefitsText: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCatModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm dark:border-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-brand-500 px-5 py-2 text-sm font-semibold text-slate-950"
                >
                  Save Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
