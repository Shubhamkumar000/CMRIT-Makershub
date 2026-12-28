import { ACTOR_ROLE_LABELS, MEETING_KIND_LABELS, type MeetingView } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, Copy, MapPin, Pencil, Send, Users, Video, XCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage, formatDate } from "@/lib/format";
import { meetingsAPI } from "../api";
import { meetingTime } from "../time";
import { MeetingFormDialog } from "./MeetingFormDialog";
import { MeetingNotes, RoleTag } from "./MeetingNotes";

// Everything about one meeting: when, who, the link (which the scheduler can add or change and send again), and
// the shared notes.
export function MeetingDetails({ meeting }: { meeting: MeetingView }) {
  const queryClient = useQueryClient();
  const [link, setLink] = useState(meeting.link);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const refresh = (updated: MeetingView) => {
    queryClient.setQueryData(["meeting", meeting.id], { meeting: updated });
    queryClient.invalidateQueries({ queryKey: ["meetings"] });
  };
  const update = useMutation({
    mutationFn: (input: Parameters<typeof meetingsAPI.update>[1]) => meetingsAPI.update(meeting.id, input),
    onSuccess: ({ meeting: updated }) => refresh(updated),
  });
  const cancelled = meeting.status === "cancelled";
  const candidates = useQuery({
    queryKey: ["meeting-candidates", meeting.startupId],
    queryFn: () => meetingsAPI.candidates(meeting.startupId!),
    enabled: editing && meeting.context === "startup" && Boolean(meeting.startupId),
  });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5">
        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            {MEETING_KIND_LABELS[meeting.kind]}
            {meeting.startupName ? ` · ${meeting.startupName}` : ""}
          </p>
          <h2 className="mt-1 text-2xl font-bold">{meeting.title}</h2>
          {cancelled && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-sm font-medium">
              <XCircle size={15} /> This meeting was cancelled
            </p>
          )}
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex gap-3">
              <CalendarClock className="mt-0.5 shrink-0 text-muted-foreground" size={18} />
              <div>
                <dt className="sr-only">When</dt>
                <dd className="font-medium">
                  {formatDate(meeting.scheduledAt)} · {meetingTime(meeting.scheduledAt, meeting.durationMinutes)}
                </dd>
              </div>
            </div>
            {meeting.mode === "in_person" ? (
              <div className="flex gap-3">
                <MapPin className="mt-0.5 shrink-0 text-muted-foreground" size={18} />
                <dd className="font-medium">{meeting.location}</dd>
              </div>
            ) : (
              <div className="flex gap-3">
                <Video className="mt-0.5 shrink-0 text-muted-foreground" size={18} />
                <div className="min-w-0 flex-1">
                  {meeting.canEdit && !cancelled ? (
                    <div className="flex gap-2">
                      <Input
                        value={link}
                        onChange={(e) => setLink(e.target.value)}
                        placeholder="Paste the Google Meet or Zoom link"
                        aria-label="Meeting link"
                      />
                      <Button
                        onClick={() => update.mutate({ link: link.trim() })}
                        disabled={update.isPending || link.trim() === meeting.link}
                      >
                        <Send size={15} /> Send
                      </Button>
                    </div>
                  ) : meeting.link ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button asChild size="sm">
                        <a href={meeting.link} target="_blank" rel="noreferrer">
                          <Video size={14} /> Join meeting
                        </a>
                      </Button>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                        onClick={async () => {
                          await navigator.clipboard.writeText(meeting.link);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1500);
                        }}
                      >
                        {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy link"}
                      </button>
                    </div>
                  ) : (
                    <span className="text-muted-foreground">The link will be added before the meeting.</span>
                  )}
                  {meeting.canEdit && !cancelled && meeting.link && (
                    <Button asChild size="sm" className="mt-2">
                      <a href={meeting.link} target="_blank" rel="noreferrer">
                        <Video size={14} /> Join meeting
                      </a>
                    </Button>
                  )}
                  {update.isError && <p className="mt-1 text-xs text-destructive">{errorMessage(update.error)}</p>}
                  {update.isSuccess && <p className="mt-1 text-xs text-emerald-600">Sent to everyone.</p>}
                </div>
              </div>
            )}
          </dl>
          {meeting.agenda && (
            <div className="mt-4 rounded-lg bg-muted/50 p-3 text-sm">
              <p className="font-semibold">Agenda</p>
              <p className="mt-1 whitespace-pre-wrap">{meeting.agenda}</p>
            </div>
          )}
          {meeting.canEdit && !cancelled && (
            <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <Pencil size={14} /> Change
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() =>
                  window.confirm("Cancel this meeting? Everyone will be told.") &&
                  update.mutate({ status: "cancelled" })
                }
              >
                Cancel meeting
              </Button>
            </div>
          )}
        </div>

        <div>
          <h3 className="mb-3 text-lg font-bold">Meeting notes</h3>
          <MeetingNotes
            meeting={meeting}
            onAdd={async (body) => refresh((await meetingsAPI.addNote(meeting.id, body)).meeting)}
          />
        </div>
      </div>

      <aside className="space-y-4">
        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <h3 className="flex items-center gap-2 font-semibold">
            <Users size={16} /> Participants
          </h3>
          <ul className="mt-3 space-y-2.5">
            {meeting.participants.map((p) => (
              <li key={p.key} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium">{p.name}</span>
                <RoleTag role={p.role} />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            Scheduled by {meeting.createdBy.name} ({ACTOR_ROLE_LABELS[meeting.createdBy.role]}). Notes are visible to
            the participants and the incubation centre.
          </p>
        </div>
      </aside>

      <MeetingFormDialog
        open={editing}
        onOpenChange={setEditing}
        existing={meeting}
        candidates={meeting.context === "startup" ? (candidates.data?.candidates ?? []) : undefined}
        selfKey={meeting.createdBy.role === "admin" ? "admin" : (meeting.createdBy.userId ?? undefined)}
        onSubmit={async (input) => {
          const { participants, ...rest } = input;
          refresh(
            (await meetingsAPI.update(meeting.id, meeting.context === "startup" ? { ...rest, participants } : rest))
              .meeting,
          );
        }}
      />
    </div>
  );
}
