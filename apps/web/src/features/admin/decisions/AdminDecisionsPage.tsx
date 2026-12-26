import type { RecommendationStatus } from "@makershub/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ShieldCheck, Sparkles } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { recommendationsAPI } from "@/features/recommendations/api";
import { RecommendationCard } from "@/features/recommendations/components/RecommendationCard";
import { cn } from "@/lib/utils";

const TABS: Array<{ id: RecommendationStatus; label: string; empty: string }> = [
  {
    id: "needs_decision",
    label: "To decide",
    empty: "Nothing to decide. Faults aren't threatening any bookings right now.",
  },
  { id: "monitoring", label: "Watching", empty: "No bookings are being watched." },
  { id: "closed", label: "Settled", empty: "Nothing settled yet." },
];

// Every booking or event at risk from a fault, across tickets: the decisions the admin has to make, soonest first.
export default function AdminDecisionsPage() {
  const [params, setParams] = useSearchParams();
  const status = (TABS.find((t) => t.id === params.get("status"))?.id ?? "needs_decision") as RecommendationStatus;
  const list = useQuery({
    queryKey: ["recommendations", "all", status],
    queryFn: () => recommendationsAPI.list({ status }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const tab = TABS.find((t) => t.id === status)!;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Sparkles /> Decisions
        </h1>
        <p className="text-sm text-muted-foreground">
          When a fault puts a booking or event at risk, the recommendation engine estimates the chance it's fixed in
          time and suggests what disrupts least. You decide; the app does the rest.
        </p>
      </div>
      <div className="flex gap-1 rounded-xl bg-muted p-1 sm:w-fit">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setParams({ status: t.id }, { replace: true })}
            aria-pressed={status === t.id}
            className={cn(
              "flex-1 rounded-lg px-3.5 py-1.5 text-sm font-semibold sm:flex-none",
              status === t.id ? "bg-card shadow-sm" : "text-muted-foreground",
            )}
          >
            {t.label} <span className="opacity-60">{list.data?.statusCounts[t.id] ?? 0}</span>
          </button>
        ))}
      </div>
      {list.isLoading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : (list.data?.recommendations.length ?? 0) === 0 ? (
        <p className="flex items-center gap-2 rounded-2xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
          <ShieldCheck size={16} className="text-emerald-600" /> {tab.empty}
        </p>
      ) : (
        <div className="space-y-3">
          {list.data!.recommendations.map((rec) => (
            <RecommendationCard key={rec.id} rec={rec} showTicket />
          ))}
        </div>
      )}
    </div>
  );
}
