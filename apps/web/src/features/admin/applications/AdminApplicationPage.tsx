import {
  ACCOUNT_TYPE_LABELS,
  ADMIN_SETTABLE_STATUSES,
  APPLICATION_STATUS_LABELS,
  isFinalApplicationStatus,
  type AdminSettableStatus,
  type ApplicationView,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarPlus, ExternalLink, Loader2, Lock, Mail, Phone, Rocket, StickyNote, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { applicationsAPI, type ApplicationDetail } from "@/features/applications/api";
import { AnswersView } from "@/features/applications/components/AnswersView";
import { ApplicationStatusBadge } from "@/features/applications/components/ApplicationStatusBadge";
import { MeetingCard } from "@/features/meetings/components/MeetingCard";
import { MeetingFormDialog } from "@/features/meetings/components/MeetingFormDialog";
import { errorMessage, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AiSummaryPanel } from "./AiSummaryPanel";

type Tab = "summary" | "answers";

function StatusDialog({
  application,
  open,
  onOpenChange,
  onDone,
}: {
  application: ApplicationView;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: (d: ApplicationDetail) => void;
}) {
  const [status, setStatus] = useState<AdminSettableStatus>("in_review");
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const save = useMutation({
    mutationFn: () =>
      applicationsAPI.setStatus(application.id, { status, messageToApplicant: message, internalNote: note }),
    onSuccess: (d) => {
      onDone(d);
      onOpenChange(false);
      setMessage("");
      setNote("");
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update the status</DialogTitle>
          <DialogDescription>
            The applicant is notified and sees your message. The internal note stays with the admins.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {ADMIN_SETTABLE_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                className={cn(
                  "rounded-lg border px-2 py-2 text-sm font-semibold",
                  status === s
                    ? s === "rejected"
                      ? "border-rose-500 bg-rose-50 text-rose-700"
                      : "border-primary bg-primary/10 text-primary"
                    : "hover:bg-muted",
                )}
              >
                {APPLICATION_STATUS_LABELS[s]}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-msg">Message to the applicant</Label>
            <Textarea
              id="s-msg"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                status === "rejected"
                  ? "Thank them and, if you can, say what would make a stronger application."
                  : "Optional"
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-note" className="flex items-center gap-1.5">
              <Lock size={12} /> Internal note
            </Label>
            <Textarea
              id="s-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Only admins see this"
            />
          </div>
          {save.isError && <p className="text-sm text-destructive">{errorMessage(save.error)}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => save.mutate()}
            disabled={save.isPending}
            variant={status === "rejected" ? "destructive" : "default"}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function IncubateDialog({
  application,
  open,
  onOpenChange,
}: {
  application: ApplicationView;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState(application.ventureName);
  const [message, setMessage] = useState("");
  const incubate = useMutation({
    mutationFn: () => applicationsAPI.incubate(application.id, { startupName: name, messageToApplicant: message }),
    onSuccess: ({ startup }) => {
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
      navigate(`/admin/startups/${startup.id}`);
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Incubate {application.ventureName}</DialogTitle>
          <DialogDescription>
            This creates the startup and gives the founder their startup dashboard. Their profile is filled from the
            application.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="i-name">Startup name</Label>
            <Input id="i-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="i-msg">Welcome message (optional)</Label>
            <Textarea
              id="i-msg"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Welcome to the CMRIT Incubation Centre!"
            />
          </div>
          {incubate.isError && <p className="text-sm text-destructive">{errorMessage(incubate.error)}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => incubate.mutate()}
            disabled={incubate.isPending || !name.trim()}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            {incubate.isPending ? <Loader2 className="animate-spin" size={16} /> : <Rocket size={16} />} Incubate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Plain words for history entries that don't change the status.
const HISTORY_LABELS: Record<string, string> = {
  submitted: "Submitted",
  edited: "Edited by the applicant",
  meeting: "Meeting scheduled",
  incubated: "Incubated",
  withdrawn: "Withdrawn by the applicant",
};

export default function AdminApplicationPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  // Starts on the AI summary, or on the full application when AI summaries are switched off.
  const [chosenTab, setTab] = useState<Tab | null>(null);
  const [highlight, setHighlight] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<"status" | "meeting" | "incubate" | null>(null);
  const [note, setNote] = useState("");
  const opened = useRef(false);

  const query = useQuery({
    queryKey: ["admin", "application", id],
    queryFn: () => applicationsAPI.get(id),
    refetchInterval: (q) => (q.state.data?.application.summary?.status === "pending" ? 5000 : false),
  });
  const setData = (d: ApplicationDetail) => {
    queryClient.setQueryData(["admin", "application", id], d);
    void queryClient.invalidateQueries({ queryKey: ["admin", "applications"] });
  };

  // Opening a new application starts its review.
  useEffect(() => {
    if (query.data?.application.status === "submitted" && !opened.current) {
      opened.current = true;
      void applicationsAPI.open(id).then(setData);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data?.application.status, id]);

  const regenerate = useMutation({
    mutationFn: () => applicationsAPI.regenerateSummary(id),
    onSuccess: () => query.refetch(),
  });
  const addNote = useMutation({
    mutationFn: () => applicationsAPI.addNote(id, note),
    onSuccess: (d) => {
      setNote("");
      setData(d);
    },
  });

  if (query.isLoading) return <Loader2 className="mx-auto mt-16 animate-spin text-primary" />;
  if (query.isError || !query.data) return <p className="text-destructive">{errorMessage(query.error)}</p>;
  const { application, meetings } = query.data;
  const open = !isFinalApplicationStatus(application.status);
  const applicant = application.applicant!;
  const tab: Tab =
    // The summary tab first only once a summary is ready; otherwise (AI off, still writing, or it failed) the full
    // application, which is always there.
    chosenTab ?? (application.summary?.status === "ready" ? "summary" : "answers");

  const showSources = (keys: string[]) => {
    setHighlight(new Set(keys));
    setTab("answers");
    setTimeout(
      () => document.getElementById(`answer-${keys[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" }),
      60,
    );
  };

  return (
    <div className="space-y-5">
      <Link
        to="/admin/applications"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={16} /> Applications
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {application.track === "idea" ? "Idea" : "Startup"} · {application.reference}
          </p>
          <h1 className="text-2xl font-bold">{application.ventureName || "Untitled"}</h1>
        </div>
        <ApplicationStatusBadge status={application.status} className="text-sm" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-muted p-1">
              {(["summary", "answers"] as Tab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={cn(
                    "rounded-lg px-4 py-1.5 text-sm font-semibold",
                    tab === t ? "bg-card shadow-sm" : "text-muted-foreground",
                  )}
                >
                  {t === "summary" ? "AI summary" : "Full application"}
                </button>
              ))}
            </div>
            {tab === "answers" && highlight.size > 0 && (
              <button
                onClick={() => setHighlight(new Set())}
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800"
              >
                Showing {highlight.size} linked answers <X size={12} />
              </button>
            )}
          </div>
          {tab === "summary" ? (
            <AiSummaryPanel
              summary={application.summary!}
              onShowSources={showSources}
              onRegenerate={() => regenerate.mutate()}
              regenerating={regenerate.isPending}
            />
          ) : (
            <AnswersView track={application.track} answers={application.answers} highlight={highlight} />
          )}
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Applicant</p>
            <p className="mt-1 text-lg font-bold">{applicant.name}</p>
            <p className="text-sm text-muted-foreground">
              {applicant.accountType
                ? (ACCOUNT_TYPE_LABELS[applicant.accountType as keyof typeof ACCOUNT_TYPE_LABELS] ??
                  applicant.accountType)
                : "No account"}
              {applicant.institution ? ` · ${applicant.institution}` : ""}
            </p>
            <div className="mt-3 space-y-1.5 text-sm">
              {applicant.email && (
                <a href={`mailto:${applicant.email}`} className="flex items-center gap-2 hover:text-primary">
                  <Mail size={14} /> {applicant.email}
                </a>
              )}
              {applicant.phone && (
                <a href={`tel:${applicant.phone}`} className="flex items-center gap-2 hover:text-primary">
                  <Phone size={14} /> {applicant.phone}
                </a>
              )}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border bg-card p-5 shadow-sm">
            {application.status === "incubated" && application.startupId ? (
              <Button asChild className="w-full">
                <Link to={`/admin/startups/${application.startupId}`}>
                  <ExternalLink size={16} /> Open the startup
                </Link>
              </Button>
            ) : open ? (
              <>
                <Button className="w-full" onClick={() => setDialog("meeting")} disabled={!applicant.id}>
                  <CalendarPlus size={16} /> Schedule a meeting
                </Button>
                <Button
                  className="w-full bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => setDialog("incubate")}
                  disabled={!applicant.id}
                >
                  <Rocket size={16} /> Incubate
                </Button>
                <Button className="w-full" variant="outline" onClick={() => setDialog("status")}>
                  Update status
                </Button>
                {!applicant.id && (
                  <p className="text-xs text-muted-foreground">
                    Sent without an account (older form): the applicant must apply again with an account.
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                This application is {application.statusLabel.toLowerCase()}.
              </p>
            )}
          </div>

          {meetings.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Meetings</h3>
              {meetings.map((m) => (
                <MeetingCard key={m.id} meeting={m} compact />
              ))}
            </div>
          )}

          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <h3 className="font-semibold">History</h3>
            <ol className="mt-3 space-y-3 border-l pl-4">
              {application.events
                .slice()
                .reverse()
                .map((e, i) => (
                  <li key={`${e.at}-${i}`} className="relative text-sm">
                    <span
                      className={cn(
                        "absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card",
                        e.action === "note" ? "bg-amber-400" : "bg-primary",
                      )}
                    />
                    <p className="font-medium">
                      {e.action === "note"
                        ? "Internal note"
                        : e.status
                          ? APPLICATION_STATUS_LABELS[e.status]
                          : (HISTORY_LABELS[e.action] ?? e.action)}
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {e.by === "admin" ? "Incubation centre" : e.by}
                      </span>
                    </p>
                    {e.message && <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground">“{e.message}”</p>}
                    {e.internalNote && (
                      <p className="mt-1 flex gap-1.5 whitespace-pre-wrap rounded-md bg-amber-50 px-2 py-1 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                        <Lock size={12} className="mt-0.5 shrink-0" /> {e.internalNote}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">{formatDateTime(e.at)}</p>
                  </li>
                ))}
            </ol>
            <div className="mt-4 flex gap-2">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add an internal note"
                onKeyDown={(e) => e.key === "Enter" && note.trim() && addNote.mutate()}
              />
              <Button
                size="icon"
                variant="outline"
                onClick={() => addNote.mutate()}
                disabled={!note.trim()}
                aria-label="Add note"
              >
                <StickyNote size={16} />
              </Button>
            </div>
          </div>
        </aside>
      </div>

      <StatusDialog
        application={application}
        open={dialog === "status"}
        onOpenChange={(o) => setDialog(o ? "status" : null)}
        onDone={setData}
      />
      <IncubateDialog
        application={application}
        open={dialog === "incubate"}
        onOpenChange={(o) => setDialog(o ? "incubate" : null)}
      />
      <MeetingFormDialog
        open={dialog === "meeting"}
        onOpenChange={(o) => setDialog(o ? "meeting" : null)}
        defaultTitle={`Discussion: ${application.ventureName}`}
        description={`${applicant.name} gets the invite in the app and by email.`}
        onSubmit={async (input) => setData(await applicationsAPI.scheduleMeeting(id, input))}
      />
    </div>
  );
}
