import { makerspaceDateKey, type MeetingView } from "@makershub/shared";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarCheck,
  Handshake,
  ArrowRight,
  Building2,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  FileStack,
  Globe2,
  Inbox,
  MessagesSquare,
  PackageCheck,
  PencilLine,
  Rocket,
  Wrench,
  type LucideIcon,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import { CountUp, Stagger, StaggerItem } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { MeetingCard } from "@/features/meetings/components/MeetingCard";
import { eventWhen } from "@/features/events/time";
import { apiRequest } from "@/lib/http";
import { cn } from "@/lib/utils";

type Overview = {
  decisions?: { needed: number };
  applications: { new: number; open: number };
  startups: {
    active: number;
    feedPending: number;
    discontinueRequests: number;
    updatesOverdue: number;
    unread: number;
  };
  msme: { new: number; inDiscussion: number; supportWaiting: number; unread: number; active: number };
  tickets: { open: number };
  bookings: { today: number };
  events: { drafts: number; upcoming: { id: string; title: string; slug: string; startsAt: string; endsAt: string }[] };
  meetings: MeetingView[];
};

// `label` is plural; `one` is the wording for a count of 1.
type Todo = { count: number; label: string; one: string; to: string; icon: LucideIcon; tone: string };

// The admin's home: everything that needs attention today, across modules.
export default function AdminOverviewPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: (): Promise<Overview> => apiRequest("/admin/overview"),
    refetchInterval: 60_000,
  });
  if (isError && !data) {
    return (
      <div className="space-y-3 py-16 text-center">
        <p className="text-muted-foreground">The overview couldn't be loaded. The server may be waking up.</p>
        <Button variant="outline" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (isLoading || !data) return <p className="py-16 text-center text-muted-foreground">Loading…</p>;

  const todos: Todo[] = [
    {
      count: data.decisions?.needed ?? 0,
      label: "bookings at risk from faults need a decision",
      one: "booking at risk from a fault needs a decision",
      to: "/admin/decisions",
      icon: Sparkles,
      tone: "text-amber-600 bg-amber-50",
    },
    {
      count: data.applications.new,
      label: "new applications to review",
      one: "new application to review",
      to: "/admin/applications?status=submitted",
      icon: FileStack,
      tone: "text-sky-600 bg-sky-50",
    },
    {
      count: data.startups.feedPending,
      label: "startups waiting for feed approval",
      one: "startup waiting for feed approval",
      to: "/admin/startups?attention=feed_pending",
      icon: Globe2,
      tone: "text-violet-600 bg-violet-50",
    },
    {
      count: data.startups.unread,
      label: "startups with unread messages",
      one: "startup with unread messages",
      to: "/admin/startups?attention=unread",
      icon: MessagesSquare,
      tone: "text-primary bg-primary/10",
    },
    {
      count: data.startups.discontinueRequests,
      label: "requests to discontinue a startup",
      one: "request to discontinue a startup",
      to: "/admin/startups?attention=discontinue_requested",
      icon: Rocket,
      tone: "text-rose-600 bg-rose-50",
    },
    {
      count: data.msme.new,
      label: "new MSME requests to connect",
      one: "new MSME request to connect",
      to: "/admin/msme?tab=requests&status=new",
      icon: Inbox,
      tone: "text-amber-600 bg-amber-50",
    },
    {
      count: data.msme.inDiscussion,
      label: "MSME requests in discussion (onboard or decline)",
      one: "MSME request in discussion (onboard or decline)",
      to: "/admin/msme?tab=requests&status=in_discussion",
      icon: Inbox,
      tone: "text-sky-600 bg-sky-50",
    },
    {
      count: data.msme.supportWaiting,
      label: "MSME support requests waiting for approval",
      one: "MSME support request waiting for approval",
      to: "/admin/msme?tab=support&status=requested",
      icon: PackageCheck,
      tone: "text-emerald-600 bg-emerald-50",
    },
    {
      count: data.msme.unread,
      label: "MSME partners with unread messages",
      one: "MSME partner with unread messages",
      to: "/admin/msme?tab=partners&status=all",
      icon: Building2,
      tone: "text-primary bg-primary/10",
    },
    {
      count: data.tickets.open,
      label: "open tickets",
      one: "open ticket",
      to: "/admin/tickets",
      icon: Wrench,
      tone: "text-orange-600 bg-orange-50",
    },
    {
      count: data.startups.updatesOverdue,
      label: "startups with an overdue weekly update",
      one: "startup with an overdue weekly update",
      to: "/admin/startups?attention=update_overdue",
      icon: PencilLine,
      tone: "text-slate-600 bg-slate-100",
    },
    {
      count: data.events.drafts,
      label: "event drafts not published",
      one: "event draft not published",
      to: "/admin/events?status=draft",
      icon: CalendarRange,
      tone: "text-slate-600 bg-slate-100",
    },
  ].filter((t) => t.count > 0);

  const stats = [
    { label: "Open applications", value: data.applications.open, to: "/admin/applications", icon: Inbox },
    { label: "Startups incubating", value: data.startups.active, to: "/admin/startups", icon: Rocket },
    { label: "MSME partners", value: data.msme.active, to: "/admin/msme?tab=partners", icon: Handshake },
    {
      icon: CalendarCheck,
      label: "Bookings today",
      value: data.bookings.today,
      to: `/admin/bookings?from=${makerspaceDateKey(new Date())}&to=${makerspaceDateKey(new Date())}&state=any`,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">
          Good {new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"} 👋
        </h1>
        <p className="text-sm text-muted-foreground">Here's what needs your attention.</p>
      </div>
      <Stagger className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <StaggerItem key={s.label}>
            <Link
              to={s.to}
              className="group relative flex h-full items-start justify-between gap-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lift"
            >
              <span>
                <CountUp value={String(s.value)} className="block font-display text-3xl font-extrabold" />
                <span className="text-sm text-muted-foreground">{s.label}</span>
              </span>
              <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-white sm:flex">
                <s.icon size={19} />
              </span>
            </Link>
          </StaggerItem>
        ))}
      </Stagger>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-2xl border bg-card shadow-sm">
          <h2 className="border-b px-5 py-3 font-bold">To do</h2>
          {todos.length === 0 ? (
            <p className="flex items-center gap-2 px-5 py-8 text-sm text-muted-foreground">
              <CheckCircle2 className="text-emerald-500" /> All caught up. Nothing is waiting for you.
            </p>
          ) : (
            <ul className="divide-y">
              {todos.map((t) => (
                <li key={t.label}>
                  <Link to={t.to} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-muted/40">
                    <span className={cn("rounded-xl p-2.5", t.tone)}>
                      <t.icon size={18} />
                    </span>
                    <span className="flex-1 text-sm">
                      <span className="text-lg font-bold tabular-nums">{t.count}</span>{" "}
                      {t.count === 1 ? t.one : t.label}
                    </span>
                    <ArrowRight size={16} className="text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="space-y-6">
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-bold">
              <CalendarClock size={17} /> Meetings today and tomorrow
            </h2>
            <div className="mt-3 space-y-2">
              {data.meetings.length === 0 ? (
                <p className="text-sm text-muted-foreground">No meetings.</p>
              ) : (
                data.meetings.map((m) => <MeetingCard key={m.id} meeting={m} compact />)
              )}
            </div>
          </section>
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-bold">
                <CalendarRange size={17} /> Coming up
              </h2>
              <Link to="/admin/events" className="text-sm font-semibold text-primary hover:underline">
                Events
              </Link>
            </div>
            <ul className="mt-3 space-y-2 text-sm">
              {data.events.upcoming.length === 0 ? (
                <li className="text-muted-foreground">No events in the next 30 days.</li>
              ) : (
                data.events.upcoming.map((e) => (
                  <li key={e.id}>
                    <Link to={`/admin/events/${e.id}`} className="block rounded-lg px-2 py-1.5 hover:bg-muted">
                      <span className="font-semibold">{e.title}</span>
                      <span className="block text-xs text-muted-foreground">{eventWhen(e)}</span>
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
