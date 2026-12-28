import { BUSINESS_STATUS_LABELS, MSME_APPLICATION_STATUS_LABELS, type MsmeApplicationStatus } from "@makershub/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Building2, Inbox, PackageCheck, Search } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Pager } from "@/components/common/Pager";
import { Input } from "@/components/ui/input";
import { msmeAPI } from "@/features/msme/api";
import { RequestStatus } from "@/features/msme/dashboard/sections";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

type Tab = "requests" | "partners" | "support";
const STATUS_STYLE: Record<MsmeApplicationStatus, string> = {
  new: "bg-amber-100 text-amber-800",
  in_discussion: "bg-sky-100 text-sky-800",
  onboarded: "bg-emerald-100 text-emerald-800",
  declined: "bg-muted text-muted-foreground",
};

const REQUEST_FILTERS = ["open", "new", "in_discussion", "onboarded", "declined", "all"] as const;
type RequestFilter = (typeof REQUEST_FILTERS)[number];

// Filters live in the URL (?tab=requests&status=new&page=2): the overview links straight to them, and going back
// from a request keeps them.
function useListParams<T extends string>(allowed: readonly T[], fallback: T) {
  const [params, setParams] = useSearchParams();
  const raw = params.get("status") ?? fallback;
  const status = (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const set = (next: { status?: T; page?: number }) => {
    const merged = new URLSearchParams(params);
    if (next.status !== undefined) {
      merged.set("status", next.status);
      merged.delete("page");
    }
    if (next.page !== undefined) merged.set("page", String(next.page));
    setParams(merged, { replace: true });
  };
  return { status, page, set };
}

function Requests({ q }: { q: string }) {
  const { status: filter, page, set } = useListParams<RequestFilter>(REQUEST_FILTERS, "open");
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "msme-apps", filter, q, page],
    queryFn: () => msmeAPI.applications({ status: filter === "all" ? undefined : filter, q: q || undefined, page }),
    placeholderData: keepPreviousData,
  });
  const counts = data?.statusCounts ?? {};
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {REQUEST_FILTERS.map((s) => (
          <button
            key={s}
            onClick={() => set({ status: s })}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-medium",
              filter === s ? "border-primary bg-primary text-primary-foreground" : "bg-card",
            )}
          >
            {s === "open" ? "Needs action" : s === "all" ? "All" : MSME_APPLICATION_STATUS_LABELS[s]}{" "}
            <span className="opacity-70">
              {s === "open"
                ? (counts.new ?? 0) + (counts.in_discussion ?? 0)
                : s === "all"
                  ? Object.values(counts).reduce((a, n) => a + (n ?? 0), 0)
                  : (counts[s] ?? 0)}
            </span>
          </button>
        ))}
      </div>
      {isLoading ? (
        <p className="py-10 text-center text-muted-foreground">Loading…</p>
      ) : (data?.applications.length ?? 0) === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card py-14 text-center text-muted-foreground">
          No requests here.
        </div>
      ) : (
        <div className="grid gap-3">
          {data!.applications.map((a) => (
            <Link
              key={a.id}
              to={`/admin/msme/requests/${a.id}`}
              className="flex min-w-0 items-start gap-4 rounded-2xl border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md"
            >
              <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
                <Building2 size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-bold">{a.businessName}</span>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_STYLE[a.status])}>
                    {MSME_APPLICATION_STATUS_LABELS[a.status]}
                  </span>
                </span>
                <span className="block text-sm text-muted-foreground">
                  {a.industry} · {a.city} · {a.enterpriseCategory ?? ""} {a.majorActivity ?? ""}
                </span>
                <span className="mt-1 block truncate text-xs text-muted-foreground">
                  {a.contactName} · needs {a.supportOptions.join(", ")} · {a.reference}
                </span>
              </span>
              <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{timeAgo(a.createdAt)}</span>
            </Link>
          ))}
        </div>
      )}
      {data && <Pager page={page} total={data.total} pageSize={data.pageSize} onPage={(p) => set({ page: p })} />}
    </div>
  );
}

const PARTNER_FILTERS = ["active", "paused", "closed", "all"] as const;

function Partners({ q }: { q: string }) {
  const { status: filter, set } = useListParams(PARTNER_FILTERS, "active");
  const status = filter === "all" ? "" : filter;
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "businesses", status, q],
    queryFn: () => msmeAPI.businesses({ status: status || undefined, q: q || undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {["active", "paused", "closed", ""].map((s) => (
          <button
            key={s || "all"}
            onClick={() => set({ status: (s || "all") as (typeof PARTNER_FILTERS)[number] })}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-medium",
              status === s ? "border-primary bg-primary text-primary-foreground" : "bg-card",
            )}
          >
            {s ? BUSINESS_STATUS_LABELS[s as keyof typeof BUSINESS_STATUS_LABELS] : "All"}
          </button>
        ))}
      </div>
      {isLoading ? (
        <p className="py-10 text-center text-muted-foreground">Loading…</p>
      ) : (data?.businesses.length ?? 0) === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card py-14 text-center text-muted-foreground">
          No partners here yet. Onboard a request to add one.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data!.businesses.map((b) => (
            <Link
              key={b.id}
              to={`/admin/msme/businesses/${b.id}`}
              className="flex min-w-0 flex-col rounded-2xl border bg-card p-4 shadow-sm transition hover:shadow-lg"
            >
              <p className="truncate font-bold">{b.businessName}</p>
              <p className="truncate text-sm text-muted-foreground">
                {b.industry} · {b.city}
              </p>
              <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                {!b.ownerJoined && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    Invite not accepted
                  </span>
                )}
                {b.openRequests > 0 && (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
                    {b.openRequests} open requests
                  </span>
                )}
                {b.unreadMessages > 0 && (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                    {b.unreadMessages} unread
                  </span>
                )}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">Partner since {formatDate(b.onboardedAt)}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

const SUPPORT_FILTERS = ["open", "requested", "completed", "all"] as const;

function SupportQueue() {
  const { status: filter, set } = useListParams(SUPPORT_FILTERS, "open");
  const status = filter === "all" ? "" : filter;
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "support", status],
    queryFn: () => msmeAPI.allRequests(status || undefined),
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {[
          ["open", "Open"],
          ["requested", "Waiting for approval"],
          ["completed", "Completed"],
          ["", "All"],
        ].map(([s, label]) => (
          <button
            key={s || "all"}
            onClick={() => set({ status: (s || "all") as (typeof SUPPORT_FILTERS)[number] })}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-medium",
              status === s ? "border-primary bg-primary text-primary-foreground" : "bg-card",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {isLoading ? (
        <p className="py-10 text-center text-muted-foreground">Loading…</p>
      ) : (data?.requests.length ?? 0) === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card py-14 text-center text-muted-foreground">
          Nothing in the queue.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <ul className="divide-y">
            {data!.requests.map((r) => (
              <li key={r.id}>
                <Link
                  to={`/admin/msme/businesses/${r.businessId}?tab=requests`}
                  className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-muted/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{r.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {r.businessName} · {r.category} · {r.priority} priority · {timeAgo(r.createdAt)}
                    </p>
                  </div>
                  <RequestStatus status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function AdminMsmePage() {
  const [params, setParams] = useSearchParams();
  const tab = (
    ["requests", "partners", "support"].includes(params.get("tab") ?? "") ? params.get("tab") : "requests"
  ) as Tab;
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 300);
  const tabs: { id: Tab; label: string; icon: typeof Inbox }[] = [
    { id: "requests", label: "Requests to connect", icon: Inbox },
    { id: "partners", label: "Partners", icon: Building2 },
    { id: "support", label: "Support queue", icon: PackageCheck },
  ];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Building2 /> MSME partners
        </h1>
        <p className="text-sm text-muted-foreground">
          Businesses that asked to connect, onboarded partners, and the support they've asked for.
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-muted p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setParams({ tab: t.id }, { replace: true })}
              aria-pressed={tab === t.id}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold",
                tab === t.id ? "bg-card shadow-sm" : "text-muted-foreground",
              )}
            >
              <t.icon size={15} /> {t.label}
            </button>
          ))}
        </div>
        {tab !== "support" && (
          <div className="relative sm:w-72">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Business, contact, Udyam no."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        )}
      </div>
      {tab === "requests" ? <Requests q={q} /> : tab === "partners" ? <Partners q={q} /> : <SupportQueue />}
    </div>
  );
}
