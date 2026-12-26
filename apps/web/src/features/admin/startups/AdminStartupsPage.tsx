import { STARTUP_STATUS_LABELS, type AdminStartupsQuery, type StartupStatus } from "@makershub/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertCircle, Clock, Globe2, MessagesSquare, Plus, Rocket, Search } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Pager } from "@/components/common/Pager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { startupsAPI } from "@/features/startups/api";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatDate } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import { AddStartupDialog } from "./AddStartupDialog";

type Attention = NonNullable<AdminStartupsQuery["attention"]>;
const STATUS_FILTERS: { id: StartupStatus | "all"; label: string }[] = [
  { id: "incubating", label: "Incubating" },
  { id: "graduated", label: "Alumni" },
  { id: "discontinued", label: "Discontinued" },
  { id: "all", label: "All" },
];
const ATTENTION: { id: Attention; label: string; icon: typeof Clock }[] = [
  { id: "feed_pending", label: "Feed approval", icon: Globe2 },
  { id: "unread", label: "Unread messages", icon: MessagesSquare },
  { id: "update_overdue", label: "Update overdue", icon: Clock },
  { id: "discontinue_requested", label: "Discontinue requests", icon: AlertCircle },
];

export default function AdminStartupsPage() {
  const [params, setParams] = useSearchParams();
  const status = (STATUS_FILTERS.find((f) => f.id === params.get("status"))?.id ?? "incubating") as
    StartupStatus | "all";
  const attention = ATTENTION.find((a) => a.id === params.get("attention"))?.id;
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const q = useDebouncedValue(search.trim(), 300);
  const page = Math.max(1, Number(params.get("page")) || 1);
  const query = { status: status === "all" || attention ? undefined : status, attention, q: q || undefined, page };
  const list = useQuery({
    queryKey: ["admin", "startups", query],
    queryFn: () => startupsAPI.list(query),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const data = list.data;

  const set = (next: Record<string, string>) => setParams(next, { replace: true });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Rocket /> Startups
          </h1>
          <p className="text-sm text-muted-foreground">
            Every incubated startup: progress, meetings, mentors, budget, messages and feed.
          </p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus size={16} /> Add a startup
        </Button>
      </div>
      <AddStartupDialog open={adding} onOpenChange={setAdding} />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {ATTENTION.map(({ id, label, icon: Icon }) => {
          const count =
            id === "feed_pending"
              ? data?.feedPending
              : id === "discontinue_requested"
                ? data?.discontinueRequests
                : undefined;
          return (
            <button
              key={id}
              onClick={() => set(attention === id ? {} : { attention: id })}
              className={cn(
                "flex items-center gap-3 rounded-xl border bg-card p-3 text-left text-sm transition hover:border-primary/40",
                attention === id && "border-primary ring-2 ring-primary/20",
              )}
            >
              <Icon size={18} className="text-primary" />
              <span className="flex-1 font-semibold">{label}</span>
              {count !== undefined && count > 0 && (
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-amber-950">{count}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => set({ status: id })}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium",
                !attention && status === id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card hover:border-primary/40",
              )}
            >
              {label} {id !== "all" && <span className="opacity-70">{data?.statusCounts[id] ?? 0}</span>}
            </button>
          ))}
        </div>
        <div className="relative lg:w-72">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Startup or founder"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search startups"
          />
        </div>
      </div>

      {list.isLoading ? (
        <p className="py-10 text-center text-muted-foreground">Loading…</p>
      ) : !data || data.startups.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card py-14 text-center text-muted-foreground">
          No startups here. Startups appear when you incubate an application.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.startups.map((s) => (
            <Link
              key={s.id}
              to={`/admin/startups/${s.id}`}
              className="group flex flex-col rounded-2xl border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div className="flex items-center gap-3">
                {s.logo ? (
                  <img src={imageUrl(s.logo, 96)} alt="" className="h-12 w-12 rounded-xl border object-cover" />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-cyan-600 text-lg font-extrabold text-white">
                    {s.name.slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-bold group-hover:text-primary">{s.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {s.founderName} · {s.founderTag}
                  </p>
                </div>
              </div>
              {s.tagline && <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{s.tagline}</p>}
              <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">
                  {STARTUP_STATUS_LABELS[s.status]}
                </span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">{s.stage}</span>
                {s.feedStatus === "pending" && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    Feed approval
                  </span>
                )}
                {s.feedStatus === "live" && !s.feedHidden && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                    On feed
                  </span>
                )}
                {s.unreadMessages > 0 && (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
                    {s.unreadMessages} unread
                  </span>
                )}
                {s.weeklyUpdateOverdue && (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                    Update overdue
                  </span>
                )}
                {s.discontinueRequested && (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                    Wants to stop
                  </span>
                )}
              </div>
              <p className="mt-3 text-[11px] text-muted-foreground">
                Since {formatDate(s.incubatedAt)} · {s.mentorCount} mentor{s.mentorCount === 1 ? "" : "s"}
              </p>
            </Link>
          ))}
        </div>
      )}
      {data && (
        <Pager
          page={page}
          total={data.total}
          pageSize={data.pageSize}
          onPage={(p) => {
            const next = new URLSearchParams(params);
            next.set("page", String(p));
            setParams(next, { replace: true });
          }}
        />
      )}
    </div>
  );
}
