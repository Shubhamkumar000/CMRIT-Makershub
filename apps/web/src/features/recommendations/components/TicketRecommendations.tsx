import { RECOMMENDATION_HORIZON_HOURS, type TicketView } from "@makershub/shared";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, Sparkles } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { recommendationsAPI } from "../api";
import { RecommendationCard } from "./RecommendationCard";

// On the admin ticket page: every booking or event this fault puts at risk, with the engine's advice.
export function TicketRecommendations({ ticket }: { ticket: TicketView }) {
  const [showSettled, setShowSettled] = useState(false);
  const list = useQuery({
    queryKey: ["recommendations", "ticket", ticket.id, ticket.status, ticket.faultType, ticket.severity],
    queryFn: () => recommendationsAPI.list({ ticketId: ticket.id }),
    refetchInterval: 60_000,
  });
  const recs = list.data?.recommendations ?? [];
  const open = recs.filter((r) => r.status !== "closed");
  const settled = recs.filter((r) => r.status === "closed");
  const days = RECOMMENDATION_HORIZON_HOURS / 24;

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 font-semibold text-foreground">
        <Sparkles size={18} className="text-primary" /> Bookings at risk
        {open.some((r) => r.status === "needs_decision") && (
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-amber-950">
            {open.filter((r) => r.status === "needs_decision").length} to decide
          </span>
        )}
      </h2>
      {list.isLoading ? (
        <Skeleton className="h-32 rounded-2xl" />
      ) : !ticket.item ? (
        <p className="rounded-2xl border border-dashed bg-card p-4 text-sm text-muted-foreground">
          This ticket isn't linked to a catalogue item, so bookings that depend on it can't be found.
        </p>
      ) : open.length === 0 ? (
        <p className="flex items-center gap-2 rounded-2xl border border-dashed bg-card p-4 text-sm text-muted-foreground">
          <ShieldCheck size={16} className="text-emerald-600" />
          {ticket.status === "resolved" || ticket.status === "closed"
            ? "Nothing to decide: the repair is done."
            : settled.length > 0
              ? "Nothing left to decide for this fault."
              : `No bookings or events depend on this in the next ${days} days.`}
        </p>
      ) : (
        open.map((rec) => <RecommendationCard key={rec.id} rec={rec} />)
      )}
      {settled.length > 0 && (
        <div>
          <button className="text-sm text-primary hover:underline" onClick={() => setShowSettled((s) => !s)}>
            {showSettled ? "Hide" : "Show"} {settled.length} settled
          </button>
          {showSettled && (
            <div className="mt-2 space-y-2">
              {settled.map((rec) => (
                <RecommendationCard key={rec.id} rec={rec} />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
