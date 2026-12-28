import type { EventStatus } from "@makershub/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarPlus, CalendarRange, Search } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pager } from "@/components/common/Pager";
import { eventsAPI } from "@/features/events/api";
import { eventWhen, phaseBadge } from "@/features/events/time";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { imageUrl } from "@/lib/media";
import { EventPoster } from "@/features/events/components/EventPoster";
import { cn } from "@/lib/utils";

const TABS: { id: EventStatus; label: string }[] = [
  { id: "published", label: "On the home page" },
  { id: "draft", label: "Drafts" },
  { id: "archived", label: "Archive" },
];

export default function AdminEventsPage() {
  const [params, setParams] = useSearchParams();
  const status = (TABS.find((t) => t.id === params.get("status"))?.id ?? "published") as EventStatus;
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 300);
  const page = Math.max(1, Number(params.get("page")) || 1);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "events", status, q, page],
    queryFn: () => eventsAPI.adminList({ status, q: q || undefined, page }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <CalendarRange /> Events
          </h1>
          <p className="text-sm text-muted-foreground">
            Published events show on the home page, soonest first. Ended events stay until you archive them.
          </p>
        </div>
        <Button asChild>
          <Link to="/admin/events/new">
            <CalendarPlus size={16} /> New event
          </Link>
        </Button>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 rounded-xl bg-muted p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setParams({ status: t.id }, { replace: true })}
              aria-pressed={status === t.id}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-sm font-semibold",
                status === t.id ? "bg-card shadow-sm" : "text-muted-foreground",
              )}
            >
              {t.label} <span className="opacity-60">{data?.statusCounts[t.id] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search events"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (page > 1) setParams({ status }, { replace: true });
            }}
          />
        </div>
      </div>
      {isLoading ? (
        <p className="py-10 text-center text-muted-foreground">Loading…</p>
      ) : (data?.events.length ?? 0) === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card py-14 text-center text-muted-foreground">
          {status === "draft"
            ? "No drafts."
            : status === "archived"
              ? "Nothing archived."
              : "No published events. Create one to show it on the home page."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data!.events.map((event) => {
            const badge = phaseBadge(event);
            return (
              <Link
                key={event.id}
                to={`/admin/events/${event.id}`}
                className="group overflow-hidden rounded-2xl border bg-card shadow-sm transition hover:shadow-lg"
              >
                <div className="relative aspect-[16/9] bg-slate-100">
                  {event.posterUrl ? (
                    <img src={imageUrl(event.posterUrl, 600)} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <EventPoster event={event} />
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
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">{event.type}</p>
                  <p className="truncate font-bold group-hover:text-primary">{event.title}</p>
                  <p className="text-sm text-muted-foreground">{eventWhen(event)}</p>
                  {!event.registrationUrl && status !== "archived" && (
                    <p className="mt-1 text-xs text-amber-700">No registration link yet</p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
      {data && (
        <Pager
          page={page}
          total={data.total}
          pageSize={data.pageSize}
          onPage={(p) => setParams({ status, page: String(p) }, { replace: true })}
        />
      )}
    </div>
  );
}
