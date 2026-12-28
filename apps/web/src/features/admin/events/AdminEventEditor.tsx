import {
  EVENT_MODE_LABELS,
  EVENT_MODES,
  EVENT_TYPES,
  eventSchema,
  makerspaceDateKey,
  makerspaceTime,
  MAX_EVENT_PHOTOS,
  type EventInput,
  type EventMode,
  type EventType,
  type EventView,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ExternalLink,
  ImagePlus,
  Loader2,
  Save,
  Send,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { eventsAPI } from "@/features/events/api";
import { inventoryAPI } from "@/features/inventory/api";
import { eventWhen, phaseBadge } from "@/features/events/time";
import { uploadsAPI } from "@/features/uploads/api";
import { errorMessage } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { EventPoster } from "@/features/events/components/EventPoster";
import { cn } from "@/lib/utils";

type Form = Omit<EventInput, "startsAt" | "endsAt" | "registrationDeadline" | "expectedAttendance"> & {
  expectedAttendance: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  deadlineDate: string;
  deadlineTime: string;
};

const blank = (): Form => ({
  title: "",
  type: "Hackathon",
  summary: "",
  posterUrl: "",
  photos: [],
  mode: "in_person",
  venue: "",
  roomId: null,
  expectedAttendance: "",
  description: "",
  prizes: "",
  eligibility: "",
  teamSize: "",
  contactName: "",
  contactInfo: "",
  registrationUrl: "",
  results: "",
  startDate: "",
  startTime: "09:00",
  endDate: "",
  endTime: "17:00",
  deadlineDate: "",
  deadlineTime: "23:59",
});

const split = (iso: string) =>
  iso ? { date: makerspaceDateKey(new Date(iso)), time: makerspaceTime(new Date(iso)) } : { date: "", time: "" };
const join = (date: string, time: string) => (date ? `${date}T${time || "00:00"}:00+05:30` : "");

const fromEvent = (e: EventView): Form => {
  const s = split(e.startsAt);
  const en = split(e.endsAt);
  const d = split(e.registrationDeadline);
  const {
    startsAt: _s,
    endsAt: _e,
    registrationDeadline: _d,
    id: _i,
    slug: _sl,
    status: _st,
    publishedAt: _p,
    archivedAt: _a,
    createdAt: _c,
    updatedAt: _u,
    roomName: _rn,
    expectedAttendance,
    ...rest
  } = e;
  return {
    ...rest,
    expectedAttendance: expectedAttendance ? String(expectedAttendance) : "",
    startDate: s.date,
    startTime: s.time,
    endDate: en.date,
    endTime: en.time,
    deadlineDate: d.date,
    deadlineTime: d.time || "23:59",
  };
};

const toInput = (f: Form): EventInput => {
  const { startDate, startTime, endDate, endTime, deadlineDate, deadlineTime, expectedAttendance, ...rest } = f;
  const people = Number(expectedAttendance);
  return {
    ...rest,
    expectedAttendance: expectedAttendance && Number.isInteger(people) && people > 0 ? people : null,
    startsAt: join(startDate, startTime),
    endsAt: join(endDate || startDate, endTime),
    registrationDeadline: join(deadlineDate, deadlineTime),
  };
};

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="font-semibold">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default function AdminEventEditor() {
  const { id } = useParams();
  const isNew = !id || id === "new";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const rooms = useQuery({
    queryKey: ["inventory", "rooms"],
    queryFn: () => inventoryAPI.list({ kind: "room" }),
  });
  const existing = useQuery({
    queryKey: ["admin", "event", id],
    queryFn: () => eventsAPI.adminGet(id!),
    enabled: !isNew,
  });
  const [form, setForm] = useState<Form>(blank);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<"poster" | "photos" | null>(null);
  const posterInput = useRef<HTMLInputElement>(null);
  const photosInput = useRef<HTMLInputElement>(null);
  const event = existing.data?.event;

  useEffect(() => {
    if (event) setForm(fromEvent(event));
  }, [event]);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const done = (saved: EventView) => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "events"] });
    void queryClient.invalidateQueries({ queryKey: ["events"] });
    queryClient.setQueryData(["admin", "event", saved.id], { event: saved });
    setError(null);
    if (isNew) navigate(`/admin/events/${saved.id}`, { replace: true });
  };
  const save = useMutation({
    mutationFn: async (publish: boolean) => {
      const parsed = eventSchema.safeParse(toInput(form));
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the form");
      if (isNew) return (await eventsAPI.create(parsed.data, publish)).event;
      const saved = (await eventsAPI.update(id!, parsed.data)).event;
      return publish && saved.status !== "published" ? (await eventsAPI.setStatus(id!, "published")).event : saved;
    },
    onSuccess: done,
    onError: (err) => {
      setError(errorMessage(err));
      toast({ title: "Not saved yet", description: errorMessage(err), variant: "destructive" });
    },
  });
  const status = useMutation({
    mutationFn: (next: EventView["status"]) => eventsAPI.setStatus(id!, next),
    onSuccess: ({ event: saved }) => done(saved),
    onError: (err) => toast({ title: "Could not change it", description: errorMessage(err), variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: () => eventsAPI.remove(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "events"] });
      void queryClient.invalidateQueries({ queryKey: ["events"] });
      toast({ title: "Event deleted" });
      navigate("/admin/events", { replace: true });
    },
    onError: (err) => toast({ title: "Could not delete it", description: errorMessage(err), variant: "destructive" }),
  });

  const upload = async (files: FileList | null, kind: "poster" | "photos") => {
    if (!files?.length) return;
    setUploading(kind);
    try {
      if (kind === "poster") set("posterUrl", (await uploadsAPI.uploadEventImage(files[0]!)).url);
      else {
        const urls: string[] = [];
        for (const file of Array.from(files).slice(0, MAX_EVENT_PHOTOS - form.photos.length))
          urls.push((await uploadsAPI.uploadEventImage(file)).url);
        set("photos", [...form.photos, ...urls]);
      }
    } catch (err) {
      setError(errorMessage(err, "Upload failed"));
    } finally {
      setUploading(null);
    }
  };

  if (!isNew && existing.isLoading) return <Loader2 className="mx-auto mt-16 animate-spin text-primary" />;
  const preview = {
    ...toInput(form),
    startsAt: toInput(form).startsAt || new Date().toISOString(),
    endsAt: toInput(form).endsAt || new Date().toISOString(),
  } as EventView;
  const badge = !form.startDate
    ? { label: "Set the dates", className: "bg-white/90 text-muted-foreground" }
    : event
      ? phaseBadge({ ...event, ...preview })
      : phaseBadge(preview);

  return (
    <div className="space-y-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/events"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={16} /> Events
        </Link>
        {event && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-muted px-3 py-1 text-xs font-bold uppercase">{event.status}</span>
            {event.status === "published" && (
              <Button asChild variant="ghost" size="sm">
                <Link to={`/events/${event.slug}`} target="_blank">
                  <ExternalLink size={14} /> View page
                </Link>
              </Button>
            )}
            {event.status !== "archived" ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  window.confirm(
                    "Archive this event? It leaves the home page; you can still find it in the Archive.",
                  ) && status.mutate("archived")
                }
              >
                <Archive size={14} /> Archive
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => status.mutate("draft")}>
                <ArchiveRestore size={14} /> Restore as draft
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:bg-red-50 hover:text-destructive"
              disabled={remove.isPending}
              onClick={() =>
                window.confirm(
                  `Delete "${event.title}" for good? This can't be undone. (To just take it off the site, use Archive.)`,
                ) && remove.mutate()
              }
            >
              <Trash2 size={14} /> Delete
            </Button>
          </div>
        )}
      </div>
      <h1 className="text-2xl font-bold">{isNew ? "New event" : form.title || "Event"}</h1>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="font-bold">On the card</h2>
            <Field label="Name">
              <Input
                value={form.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder="e.g. Build for Bengaluru Hackathon"
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Type">
                <select
                  value={form.type}
                  onChange={(e) => set("type", e.target.value as EventType)}
                  className="h-10 w-full rounded-md border bg-background px-2 text-sm"
                >
                  {EVENT_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Where">
                <div className="flex flex-wrap gap-2">
                  <select
                    value={form.mode}
                    onChange={(e) => set("mode", e.target.value as EventMode)}
                    className="h-10 rounded-md border bg-background px-2 text-sm"
                  >
                    {EVENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {EVENT_MODE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                  <select
                    value={form.roomId ?? ""}
                    onChange={(e) => set("roomId", e.target.value || null)}
                    className="h-10 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm"
                    aria-label="MakerSpace room"
                  >
                    <option value="">Not in a MakerSpace room</option>
                    {(rooms.data?.items ?? []).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {r.seats ? ` (${r.seats} seats)` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                {!form.roomId && (
                  <Input
                    className="mt-2"
                    value={form.venue}
                    onChange={(e) => set("venue", e.target.value)}
                    placeholder="Venue (e.g. CMRIT Main Auditorium, or online)"
                  />
                )}
                {form.roomId && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Members can't book this room while the event runs. If it has a fault, you'll get a recommendation.
                  </p>
                )}
              </Field>
            </div>
            {form.roomId && (
              <Field label="Expected people" hint="Helps find a big enough room if this one has a fault.">
                <Input
                  type="number"
                  min={1}
                  className="w-40"
                  value={form.expectedAttendance}
                  onChange={(e) => set("expectedAttendance", e.target.value)}
                />
              </Field>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Starts">
                <div className="flex gap-2">
                  <Input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
                  <Input
                    type="time"
                    value={form.startTime}
                    onChange={(e) => set("startTime", e.target.value)}
                    className="w-32"
                  />
                </div>
              </Field>
              <Field label="Ends">
                <div className="flex gap-2">
                  <Input type="date" value={form.endDate} onChange={(e) => set("endDate", e.target.value)} />
                  <Input
                    type="time"
                    value={form.endTime}
                    onChange={(e) => set("endTime", e.target.value)}
                    className="w-32"
                  />
                </div>
              </Field>
            </div>
            <Field label="Card text" hint="One or two lines shown on the home page card.">
              <Textarea rows={2} value={form.summary} onChange={(e) => set("summary", e.target.value)} />
            </Field>
            <Field
              label="Poster"
              hint="Shown on the card and the event page. You can change it any time, e.g. to a 'Winners announced' poster."
            >
              <div className="flex items-center gap-4">
                {form.posterUrl ? (
                  <img
                    src={imageUrl(form.posterUrl, 300)}
                    alt=""
                    className="h-24 w-32 rounded-xl border object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-32 items-center justify-center rounded-xl border-2 border-dashed text-xs text-muted-foreground">
                    No poster
                  </div>
                )}
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => posterInput.current?.click()}
                    disabled={uploading !== null}
                  >
                    {uploading === "poster" ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />}{" "}
                    {form.posterUrl ? "Change" : "Upload"}
                  </Button>
                  {form.posterUrl && (
                    <Button variant="ghost" size="sm" onClick={() => set("posterUrl", "")}>
                      Remove
                    </Button>
                  )}
                </div>
              </div>
              <input
                ref={posterInput}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => upload(e.target.files, "poster")}
              />
            </Field>
          </section>

          <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="font-bold">On the event page</h2>
            <Field
              label="Details"
              hint='Everything about the event. Use "## " for headings, "- " for bullet points; links become clickable.'
            >
              <Textarea
                rows={10}
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder={"## What is it?\nA 24-hour hackathon...\n\n## Themes\n- Mobility\n- Water"}
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Prizes">
                <Textarea
                  rows={3}
                  value={form.prizes}
                  onChange={(e) => set("prizes", e.target.value)}
                  placeholder={"- 1st: ₹50,000\n- 2nd: ₹25,000"}
                />
              </Field>
              <Field label="Who can take part">
                <Textarea
                  rows={3}
                  value={form.eligibility}
                  onChange={(e) => set("eligibility", e.target.value)}
                  placeholder="Students of any college in Karnataka"
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Team size">
                <Input
                  value={form.teamSize}
                  onChange={(e) => set("teamSize", e.target.value)}
                  placeholder="2–4 members"
                />
              </Field>
              <Field label="Contact person">
                <Input value={form.contactName} onChange={(e) => set("contactName", e.target.value)} />
              </Field>
              <Field label="Contact phone or email">
                <Input value={form.contactInfo} onChange={(e) => set("contactInfo", e.target.value)} />
              </Field>
            </div>
            <Field label={`More photos (up to ${MAX_EVENT_PHOTOS})`}>
              <div className="flex flex-wrap gap-2">
                {form.photos.map((url) => (
                  <div key={url} className="group relative h-20 w-28 overflow-hidden rounded-lg border">
                    <img src={imageUrl(url, 240)} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        set(
                          "photos",
                          form.photos.filter((p) => p !== url),
                        )
                      }
                      className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
                      aria-label="Remove photo"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
                {form.photos.length < MAX_EVENT_PHOTOS && (
                  <button
                    type="button"
                    onClick={() => photosInput.current?.click()}
                    className="flex h-20 w-28 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs text-muted-foreground hover:text-primary"
                  >
                    {uploading === "photos" ? <Loader2 className="animate-spin" size={18} /> : <ImagePlus size={18} />}{" "}
                    Add
                  </button>
                )}
              </div>
              <input
                ref={photosInput}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => upload(e.target.files, "photos")}
              />
            </Field>
          </section>

          <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="font-bold">Registration</h2>
            <Field label="Google Form link" hint="Anyone can open it from the event page, without logging in.">
              <Input
                value={form.registrationUrl}
                onChange={(e) => set("registrationUrl", e.target.value)}
                placeholder="https://forms.gle/…"
              />
            </Field>
            <Field
              label="Registration closes (optional)"
              hint="After this the button shows 'Registration closed'. If empty, it closes when the event ends."
            >
              <div className="flex max-w-sm gap-2">
                <Input type="date" value={form.deadlineDate} onChange={(e) => set("deadlineDate", e.target.value)} />
                <Input
                  type="time"
                  value={form.deadlineTime}
                  onChange={(e) => set("deadlineTime", e.target.value)}
                  className="w-32"
                />
              </div>
            </Field>
          </section>

          <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-sm dark:bg-amber-950/20">
            <h2 className="font-bold">Results (after the event)</h2>
            <Field
              label="Winners and highlights"
              hint="Shown at the top of the event page once filled in. The card shows 'Results out'."
            >
              <Textarea
                rows={4}
                value={form.results}
                onChange={(e) => set("results", e.target.value)}
                placeholder={"- 1st: Team Alpha\n- 2nd: Team Beta"}
              />
            </Field>
          </section>
        </div>

        <aside className="space-y-3 xl:sticky xl:top-36 xl:self-start">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Card preview</p>
          <div className="overflow-hidden rounded-3xl border bg-card shadow-lg">
            <div className="relative aspect-[4/3] bg-slate-100">
              {form.posterUrl ? (
                <img src={imageUrl(form.posterUrl, 600)} alt="" className="h-full w-full object-cover" />
              ) : (
                <EventPoster event={{ ...preview, title: form.title || "Event name" }} />
              )}
              <span
                className={cn(
                  "absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                  badge.className,
                )}
              >
                {badge.label}
              </span>
            </div>
            <div className="p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">{form.type}</p>
              <p className="font-bold">{form.title || "Event name"}</p>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{form.summary || "Card text"}</p>
              {form.startDate && <p className="mt-2 text-xs text-muted-foreground">{eventWhen(preview)}</p>}
            </div>
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t lg:left-[232px] bg-background/95 px-4 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <p className="min-w-0 text-sm">
            {error ? (
              <span className="font-medium text-destructive">{error}</span>
            ) : (
              <span className="hidden text-muted-foreground sm:inline">
                {event?.status === "archived"
                  ? "This event is archived: it isn't on the home page."
                  : "Changes appear on the home page as soon as you save a published event."}
              </span>
            )}
          </p>
          <div className="flex shrink-0 gap-2">
            {(isNew || event?.status !== "published") && (
              <Button variant="outline" onClick={() => save.mutate(false)} disabled={save.isPending}>
                <Save size={16} /> {event?.status === "archived" ? "Save" : "Save draft"}
              </Button>
            )}
            <Button onClick={() => save.mutate(true)} disabled={save.isPending}>
              {save.isPending ? (
                <Loader2 className="animate-spin" size={16} />
              ) : event?.status === "published" ? (
                <Save size={16} />
              ) : (
                <Send size={16} />
              )}
              {event?.status === "published"
                ? "Save changes"
                : event?.status === "archived"
                  ? "Publish again"
                  : "Publish"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
