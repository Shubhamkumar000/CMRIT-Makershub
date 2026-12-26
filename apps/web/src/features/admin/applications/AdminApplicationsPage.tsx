import type { ApplicationStatus, ApplicationTrack } from "@makershub/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, FileStack, Lightbulb, Rocket, Search, Sparkles } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { applicationsAPI } from "@/features/applications/api";
import { ApplicationStatusBadge } from "@/features/applications/components/ApplicationStatusBadge";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

type Filter = ApplicationStatus | "active" | "all";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "active", label: "Open" },
  { id: "submitted", label: "New" },
  { id: "in_review", label: "In review" },
  { id: "meeting_scheduled", label: "Meeting" },
  { id: "on_hold", label: "On hold" },
  { id: "incubated", label: "Incubated" },
  { id: "rejected", label: "Not selected" },
  { id: "withdrawn", label: "Withdrawn" },
  { id: "all", label: "All" },
];

const ACCOUNT_LABEL: Record<string, string> = { student: "Student", faculty: "Faculty", visitor: "Outside CMRIT" };

export default function AdminApplicationsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filter = (FILTERS.find((f) => f.id === params.get("status"))?.id ?? "active") as Filter;
  const track = (["startup", "idea"].includes(params.get("track") ?? "") ? params.get("track") : undefined) as
    ApplicationTrack | undefined;
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(search.trim(), 300);
  const query = { status: filter === "all" ? undefined : filter, track, q: q || undefined, page };
  const list = useQuery({
    queryKey: ["admin", "applications", query],
    queryFn: () => applicationsAPI.list(query),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const data = list.data;
  const counts = data?.statusCounts ?? {};
  const countOf = (id: Filter) =>
    id === "all"
      ? Object.values(counts).reduce((a, n) => a + (n ?? 0), 0)
      : id === "active"
        ? (counts.submitted ?? 0) + (counts.in_review ?? 0) + (counts.meeting_scheduled ?? 0) + (counts.on_hold ?? 0)
        : (counts[id] ?? 0);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const setParam = (key: string, value?: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <FileStack /> Applications
        </h1>
        <p className="text-sm text-muted-foreground">
          Startup and idea applications to the incubation centre. Open one to review it, meet the applicant and decide.
        </p>
      </div>

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setParam("status", id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                filter === id ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/40",
              )}
            >
              {label} <span className="opacity-70">{countOf(id)}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <select
            value={track ?? ""}
            onChange={(e) => setParam("track", e.target.value || undefined)}
            className="h-10 rounded-md border bg-card px-2 text-sm"
            aria-label="Type"
          >
            <option value="">Startups & ideas</option>
            <option value="startup">Startups</option>
            <option value="idea">Ideas</option>
          </select>
          <div className="relative w-full xl:w-72">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Name, applicant, reference"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Search applications"
            />
          </div>
        </div>
      </div>

      {list.isLoading ? (
        <p className="py-10 text-center text-muted-foreground">Loading…</p>
      ) : !data || data.applications.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card py-14 text-center text-muted-foreground">
          No applications here.
        </div>
      ) : (
        <div className="grid gap-3">
          {data.applications.map((a) => (
            <button
              key={a.id}
              onClick={() => navigate(`/admin/applications/${a.id}`)}
              className="flex w-full items-start gap-4 rounded-2xl border bg-card p-4 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md"
            >
              <span
                className={cn(
                  "mt-0.5 rounded-xl p-2.5",
                  a.track === "idea" ? "bg-amber-100 text-amber-700" : "bg-sky-100 text-sky-700",
                )}
              >
                {a.track === "idea" ? <Lightbulb size={20} /> : <Rocket size={20} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-bold">{a.ventureName || "Untitled"}</span>
                  <ApplicationStatusBadge status={a.status} />
                  {a.aiStatus === "ready" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                      <Sparkles size={11} /> Summary
                    </span>
                  )}
                </span>
                {a.pitch && <span className="mt-0.5 line-clamp-1 block text-sm text-muted-foreground">{a.pitch}</span>}
                <span className="mt-1 block text-xs text-muted-foreground">
                  {a.applicant.name} · {ACCOUNT_LABEL[a.applicant.accountType ?? ""] ?? "Applicant"}
                  {a.applicant.institution && a.applicant.accountType === "visitor"
                    ? ` (${a.applicant.institution})`
                    : ""}{" "}
                  · {a.reference}
                </span>
              </span>
              <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{timeAgo(a.createdAt)}</span>
            </button>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft size={16} />
          </Button>
          <span>
            Page {page} of {pages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            <ChevronRight size={16} />
          </Button>
        </div>
      )}
    </div>
  );
}
