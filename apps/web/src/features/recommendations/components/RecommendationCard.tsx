import {
  ACTION_LABELS,
  describeBookingTime,
  formatTime12h,
  makerspaceDateKey,
  makerspaceTime,
  type RecommendationView,
  type ScoredAction,
} from "@makershub/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ChevronDown, Info, Loader2, RefreshCw, Users } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { errorMessage, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { recommendationsAPI } from "../api";
import { actionText, chanceTone, hoursText, pct, purposeText, STATUS_STYLES, tierText } from "../labels";

const whenText = (r: RecommendationView) => {
  const start = new Date(r.subject.startsAt);
  const end = new Date(r.subject.endsAt);
  const day = makerspaceDateKey(start);
  return makerspaceDateKey(end) === day
    ? describeBookingTime(day, [{ start: makerspaceTime(start), end: makerspaceTime(end) }])
    : `${describeBookingTime(day, [{ start: makerspaceTime(start), end: makerspaceTime(start) }])} – ${makerspaceDateKey(end)}`;
};

// What accepting an option will do, in plain words.
function consequence(r: RecommendationView, a: ScoredAction) {
  const who = r.subject.kind === "event" ? "The event" : `${r.subject.ownerName}'s booking`;
  switch (a.action) {
    case "move":
      return r.subject.kind === "event"
        ? `The event moves to ${a.target?.name}, same time.`
        : `${who} moves to ${a.target?.name} at the same time and price. ${r.subject.ownerName} is notified.`;
    case "reschedule":
      return r.subject.kind === "event"
        ? "You'll set new dates on the event's page."
        : `The booking is cancelled and ${r.subject.ownerName} is asked to book another time.`;
    case "wait":
      return "Nothing changes now. The booking is watched and you're told if the advice changes.";
    case "proceed":
      return r.subject.kind === "event"
        ? "The event goes ahead as planned."
        : `${r.subject.ownerName} is told the fault isn't fixed yet and the booking goes ahead as planned.`;
  }
}

function DecideDialog({
  rec,
  option,
  onClose,
}: {
  rec: RecommendationView;
  option: ScoredAction | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [reason, setReason] = useState("");
  const recommended = option
    ? rec.latest.recommended === option.action &&
      (option.action !== "move" || rec.latest.recommendedTargetId === option.target?.id)
    : false;
  const decide = useMutation({
    mutationFn: () =>
      recommendationsAPI.decide(rec.id, {
        action: option!.action,
        targetId: option!.target?.id ?? null,
        reason,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["recommendations"] });
      void queryClient.invalidateQueries({ queryKey: ["tickets", rec.ticketId] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "overview"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "bookings"] });
      toast({ title: "Done", description: option ? consequence(rec, option) : undefined });
      onClose();
      setReason("");
      if (option?.action === "reschedule" && rec.subject.kind === "event") navigate(`/admin/events/${rec.subject.id}`);
    },
    onError: (error) => {
      toast({ title: "Not done", description: errorMessage(error), variant: "destructive" });
      void queryClient.invalidateQueries({ queryKey: ["recommendations"] });
    },
  });
  return (
    <Dialog open={option !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {option && (
          <>
            <DialogHeader>
              <DialogTitle>{actionText(option)}?</DialogTitle>
              <DialogDescription>{consequence(rec, option)}</DialogDescription>
            </DialogHeader>
            {!recommended && (
              <div className="space-y-1.5">
                <Label htmlFor="decision-reason">Why this instead of the suggestion?</Label>
                <Textarea
                  id="decision-reason"
                  rows={3}
                  maxLength={500}
                  placeholder="e.g. Technician is already on site, 15-minute fix"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">Your reasons help the advice get better over time.</p>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Back
              </Button>
              <Button
                disabled={decide.isPending || (!recommended && reason.trim().length < 3)}
                onClick={() => decide.mutate()}
              >
                {decide.isPending && <Loader2 className="animate-spin" size={16} />} Confirm
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function WhyPanel({ rec }: { rec: RecommendationView }) {
  const e = rec.latest;
  const best = e.actions[0]?.expectedCost ?? 0;
  return (
    <div className="space-y-3 rounded-xl bg-muted/40 p-3 text-sm">
      <p className="text-muted-foreground">
        Repair estimate: about {hoursText(e.estimate.median)} more of working time (likely between{" "}
        {hoursText(e.estimate.low)} and {hoursText(e.estimate.high)}).
      </p>
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">All options</p>
        <ul className="space-y-1">
          {e.actions.map((a) => (
            <li key={`${a.action}-${a.target?.id ?? ""}`} className="flex items-baseline justify-between gap-3">
              <span>
                <span className="font-medium">{actionText(a)}</span>
                <span className="text-muted-foreground"> · {a.summary}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {a.expectedCost - best < 0.005 ? "least disruption" : `+${(a.expectedCost - best).toFixed(1)}`}
              </span>
            </li>
          ))}
          {e.notPossible.map((n) => (
            <li key={n.action} className="text-muted-foreground">
              <span className="line-through">{ACTION_LABELS[n.action]}</span> · {n.reason}
            </li>
          ))}
        </ul>
        <p className="mt-1 text-[11px] text-muted-foreground">
          Numbers are expected disruption points (the research model's prototype costs), compared within this booking.
        </p>
      </div>
      {e.rejected.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Not suitable</p>
          <ul className="space-y-0.5">
            {e.rejected.map((r) => (
              <li key={r.id}>
                <span className="font-medium">{r.name}</span>
                <span className="text-muted-foreground"> · {r.reasons.join("; ")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {rec.history.length > 1 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            How the advice changed
          </p>
          <ul className="space-y-0.5 text-muted-foreground">
            {rec.history.map((h) => (
              <li key={h.at}>
                {formatTime12h(makerspaceTime(new Date(h.at)))}: {pct(h.probabilityReady)} chance →{" "}
                {h.recommended === "move" && h.targetName
                  ? `move to ${h.targetName}`
                  : ACTION_LABELS[h.recommended].toLowerCase()}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// One booking or event at risk from a fault: the engine's advice and the admin's decision.
export function RecommendationCard({ rec, showTicket = false }: { rec: RecommendationView; showTicket?: boolean }) {
  const queryClient = useQueryClient();
  const [choice, setChoice] = useState<ScoredAction | null>(null);
  const [why, setWhy] = useState(false);
  const e = rec.latest;
  const top = e.actions[0]!;
  const others = e.actions.slice(1);
  const refresh = useMutation({
    mutationFn: () => recommendationsAPI.refresh(rec.id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["recommendations"] }),
    onError: (error) => toast({ title: "Could not refresh", description: errorMessage(error), variant: "destructive" }),
  });
  const closed = rec.status === "closed";
  const style = STATUS_STYLES[rec.status];

  return (
    <article
      className={cn("rounded-2xl border bg-card p-4 shadow-sm", rec.status === "needs_decision" && "border-amber-300")}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-foreground">
            {rec.subject.kind === "event" ? rec.subject.title : purposeText(rec.subject.purpose)} ·{" "}
            {rec.subject.itemName}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <CalendarClock size={13} /> {whenText(rec)}
            </span>
            {rec.subject.isRoom && (
              <span className="inline-flex items-center gap-1">
                <Users size={13} /> {rec.subject.attendees}
              </span>
            )}
            <span>{rec.subject.kind === "event" ? "MakerSpace event" : rec.subject.ownerName}</span>
          </p>
          {showTicket && (
            <Link to={`/admin/tickets/${rec.ticketId}`} className="text-sm text-primary hover:underline">
              {rec.ticketReference}: {rec.ticketTitle}
            </Link>
          )}
        </div>
        <Badge variant="outline" className={style.className}>
          {rec.adviceChanged ? "Advice changed" : style.label}
        </Badge>
      </div>

      {closed ? (
        <div className="mt-3 space-y-1 text-sm">
          <p className="text-foreground">{rec.closedReason}</p>
          {rec.decision && (
            <p className="text-muted-foreground">
              Decided by {rec.decision.by}:{" "}
              {rec.decision.action === "move" && rec.decision.targetName
                ? `move to ${rec.decision.targetName}`
                : ACTION_LABELS[rec.decision.action].toLowerCase()}
              {rec.decision.followedRecommendation
                ? " (as suggested)"
                : ` (instead of the suggestion${rec.decision.reason ? `: "${rec.decision.reason}"` : ""})`}
            </p>
          )}
          {rec.outcome && rec.outcome.readyInTime !== null && (
            <p className="text-muted-foreground">
              Outcome: the repair {rec.outcome.readyInTime ? "was" : "was not"} done before it started.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-[150px_1fr]">
            <div>
              <p className={cn("text-4xl font-bold tabular-nums", chanceTone(e.probabilityReady))}>
                {pct(e.probabilityReady)}
              </p>
              <p className="text-xs leading-tight text-muted-foreground">chance it's fixed in time</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {e.workingHoursLeft > 0 ? `${hoursText(e.workingHoursLeft)} working time left` : "No working time left"}
              </p>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {rec.status === "monitoring" ? "Keep it as planned" : "Suggested"}
              </p>
              {rec.status === "needs_decision" ? (
                <Button className="w-full sm:w-auto" onClick={() => setChoice(top)}>
                  {actionText(top)}
                </Button>
              ) : (
                <p className="text-sm font-medium text-foreground">
                  {actionText(top)}.{" "}
                  <span className="font-normal text-muted-foreground">
                    {rec.decision
                      ? `You chose to ${ACTION_LABELS[rec.decision.action].toLowerCase()}. `
                      : "No action needed. "}
                    You'll be told if this changes.
                  </span>
                </p>
              )}
              <p className="text-sm text-muted-foreground">{e.explanation}</p>
            </div>
          </div>
          {others.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {rec.status === "needs_decision" ? "Or:" : "Change it:"}
              </span>
              {(rec.status === "monitoring" ? e.actions : others).map((a) => (
                <Button
                  key={`${a.action}-${a.target?.id ?? ""}`}
                  size="sm"
                  variant="outline"
                  onClick={() => setChoice(a)}
                >
                  {actionText(a)}
                </Button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground">
        <button className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => setWhy((w) => !w)}>
          <Info size={13} /> Why this advice{" "}
          <ChevronDown size={13} className={cn("transition-transform", why && "rotate-180")} />
        </button>
        <span className="flex items-center gap-2">
          <span>{tierText(e.predictor.tier, e.predictor.basis)}</span>
          {!closed && (
            <button
              className="inline-flex items-center gap-1 hover:text-foreground"
              disabled={refresh.isPending}
              onClick={() => refresh.mutate()}
              title="Check again now"
            >
              <RefreshCw size={12} className={cn(refresh.isPending && "animate-spin")} /> {timeAgo(e.evaluatedAt)}
            </button>
          )}
        </span>
      </div>
      {why && (
        <div className="mt-2">
          <WhyPanel rec={rec} />
        </div>
      )}
      <DecideDialog rec={rec} option={choice} onClose={() => setChoice(null)} />
    </article>
  );
}
