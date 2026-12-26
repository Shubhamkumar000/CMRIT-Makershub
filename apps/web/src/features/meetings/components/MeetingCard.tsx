import { ACTOR_ROLE_LABELS, MAKERSPACE_TIME_ZONE, MEETING_KIND_LABELS, type MeetingView } from "@makershub/shared";
import { MapPin, MessageSquareText, Users, Video } from "lucide-react";
import { Link } from "react-router-dom";
import { isLive, meetingTime } from "../time";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", timeZone: MAKERSPACE_TIME_ZONE });
const month = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { month: "short", timeZone: MAKERSPACE_TIME_ZONE });
type Props = { meeting: MeetingView; compact?: boolean; to?: string };

export function MeetingCard({ meeting, compact, to }: Props) {
  const past = new Date(meeting.scheduledAt).getTime() + meeting.durationMinutes * 60_000 < Date.now();
  const cancelled = meeting.status === "cancelled";
  const live = isLive(meeting);
  const href = to ?? `/meetings/${meeting.id}`;
  return (
    <div
      className={cn(
        "flex gap-4 rounded-xl border bg-card p-4 transition-shadow hover:shadow-md",
        (past || cancelled) && "opacity-75",
        live && "border-emerald-400 ring-2 ring-emerald-400/30",
      )}
    >
      <div
        className={cn(
          "flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl",
          cancelled ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
        )}
      >
        <span className="text-xl font-extrabold leading-none">{day(meeting.scheduledAt)}</span>
        <span className="text-[11px] font-bold uppercase">{month(meeting.scheduledAt)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={href} className="truncate font-semibold hover:underline">
            {meeting.title}
          </Link>
          {live && (
            <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
              Now
            </span>
          )}
          {cancelled && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase">Cancelled</span>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {meetingTime(meeting.scheduledAt, meeting.durationMinutes)} · {MEETING_KIND_LABELS[meeting.kind]}
        </p>
        {!compact && (
          <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <Users size={13} />
            {meeting.participants.map((p) => `${p.name} (${ACTOR_ROLE_LABELS[p.role]})`).join(", ")}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {!cancelled && !past && meeting.mode === "online" && meeting.link && (
            <Button asChild size="sm" className={cn("h-8", live ? "bg-emerald-600 hover:bg-emerald-700" : "")}>
              <a href={meeting.link} target="_blank" rel="noreferrer">
                <Video size={14} /> Join
              </a>
            </Button>
          )}
          {meeting.mode === "online" && !meeting.link && !cancelled && (
            <span className="text-xs text-amber-700 dark:text-amber-300">Link not added yet</span>
          )}
          {meeting.mode === "in_person" && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin size={13} /> {meeting.location}
            </span>
          )}
          <Link to={href} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            <MessageSquareText size={13} />{" "}
            {meeting.notes.length > 0
              ? `${meeting.notes.length} note${meeting.notes.length === 1 ? "" : "s"}`
              : "Notes"}
          </Link>
        </div>
      </div>
    </div>
  );
}
