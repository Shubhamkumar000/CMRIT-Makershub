import type { ApplicationStatus, ApplicationView, MeetingView } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, Loader2, MessageSquareText, Pencil, Rocket, Undo2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { MeetingCard } from "@/features/meetings/components/MeetingCard";
import { errorMessage, formatDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { applicationsAPI } from "../api";
import { ApplicationStatusBadge } from "./ApplicationStatusBadge";

const STAGES: { label: string; reached: (s: ApplicationStatus) => boolean }[] = [
  { label: "Submitted", reached: () => true },
  { label: "In review", reached: (s) => s !== "submitted" },
  { label: "Meeting", reached: (s) => s === "meeting_scheduled" || s === "incubated" },
  { label: "Decision", reached: (s) => s === "incubated" || s === "rejected" },
];

function Stages({ status }: { status: ApplicationStatus }) {
  if (status === "withdrawn") return null;
  return (
    <ol className="flex items-center gap-1" aria-label="Progress">
      {STAGES.map((stage, i) => {
        const reached = stage.reached(status);
        return (
          <li key={stage.label} className="flex flex-1 items-center gap-1">
            <div className="flex flex-1 flex-col items-center gap-1.5">
              <div className={cn("h-1.5 w-full rounded-full", reached ? "bg-primary" : "bg-muted")} />
              <span className={cn("text-[11px] font-semibold", reached ? "text-foreground" : "text-muted-foreground")}>
                {i === 3 && status === "incubated"
                  ? "Incubated"
                  : i === 3 && status === "rejected"
                    ? "Not selected"
                    : stage.label}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function ApplicationCard({ application }: { application: ApplicationView }) {
  const queryClient = useQueryClient();
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState("");
  const detail = useQuery({
    queryKey: ["application", application.id],
    queryFn: () => applicationsAPI.get(application.id),
  });
  const withdraw = useMutation({
    mutationFn: () => applicationsAPI.withdraw(application.id, reason),
    onSuccess: () => {
      setWithdrawing(false);
      queryClient.invalidateQueries({ queryKey: ["applications"] });
    },
  });
  const messages = application.events.filter((e) => e.message && e.action !== "submitted" && e.action !== "edited");
  const upcoming: MeetingView[] = (detail.data?.meetings ?? []).filter(
    (m) => m.status === "scheduled" && new Date(m.scheduledAt).getTime() > Date.now() - 2 * 3600_000,
  );

  return (
    <article className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {application.track === "idea" ? "Idea" : "Startup"} · {application.reference}
            </p>
            <h3 className="mt-0.5 truncate text-lg font-bold">{application.ventureName || "Untitled"}</h3>
            <p className="text-xs text-muted-foreground">Applied {formatDate(application.createdAt)}</p>
          </div>
          <ApplicationStatusBadge status={application.status} />
        </div>
        <Stages status={application.status} />

        {application.status === "incubated" && application.startupSlug && (
          <Link
            to={`/startup/${application.startupSlug}`}
            className="flex items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-primary to-cyan-500 p-4 text-white shadow-md transition hover:opacity-95"
          >
            <span className="flex items-center gap-3">
              <Rocket size={22} />
              <span>
                <span className="block font-bold">Welcome to the incubation centre!</span>
                <span className="text-sm opacity-90">Open your startup dashboard</span>
              </span>
            </span>
            <ArrowRight />
          </Link>
        )}

        {upcoming.map((meeting) => (
          <MeetingCard key={meeting.id} meeting={meeting} compact />
        ))}

        {messages.length > 0 && (
          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-sm font-semibold">
              <MessageSquareText size={15} /> From the incubation centre
            </h4>
            {messages
              .slice()
              .reverse()
              .map((event) => (
                <div key={event.at + event.action} className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
                  <p className="whitespace-pre-wrap">{event.message}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{timeAgo(event.at)}</p>
                </div>
              ))}
          </div>
        )}
      </div>

      {(application.canEdit || application.canWithdraw) && (
        <footer className="flex flex-wrap gap-2 border-t bg-muted/30 px-5 py-3">
          {application.canEdit && (
            <Button asChild size="sm" variant="outline">
              <Link to={`/applications/${application.id}/edit`}>
                <Pencil size={14} /> Edit answers
              </Link>
            </Button>
          )}
          {application.canWithdraw && (
            <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setWithdrawing(true)}>
              <Undo2 size={14} /> Withdraw
            </Button>
          )}
        </footer>
      )}

      <Dialog open={withdrawing} onOpenChange={setWithdrawing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw your application?</DialogTitle>
            <DialogDescription>
              The incubation team will stop reviewing it. You can apply again afterwards.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Why are you withdrawing? (optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {withdraw.isError && <p className="text-sm text-destructive">{errorMessage(withdraw.error)}</p>}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setWithdrawing(false)}>
              Keep it
            </Button>
            <Button variant="destructive" onClick={() => withdraw.mutate()} disabled={withdraw.isPending}>
              Withdraw
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}

// The member's incubation applications (dashboard tab).
export function MyApplications() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["applications", "mine"],
    queryFn: applicationsAPI.mine,
  });
  if (isLoading) return <Loader2 className="mx-auto mt-10 animate-spin text-primary" />;
  if (isError) return <p className="text-destructive">{errorMessage(error)}</p>;
  const applications = data?.applications ?? [];
  const canApply = !applications.some((a) => a.canWithdraw);
  return (
    <div className="space-y-5">
      {applications.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-10 text-center">
          <Rocket className="mx-auto text-primary" size={36} />
          <h3 className="mt-3 text-lg font-bold">Have a startup or an idea?</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Apply to the CMRIT Incubation Centre for lab access, mentors and support.
          </p>
          <Button asChild className="mt-5">
            <Link to="/apply">Apply now</Link>
          </Button>
        </div>
      ) : (
        <>
          {applications.map((application) => (
            <ApplicationCard key={application.id} application={application} />
          ))}
          {canApply && (
            <Button asChild variant="outline">
              <Link to="/apply">
                <CalendarClock size={16} /> Start a new application
              </Link>
            </Button>
          )}
        </>
      )}
    </div>
  );
}
