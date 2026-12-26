import type { MeetingView } from "@makershub/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/format";
import { meetingsAPI } from "../api";
import { MeetingCard } from "./MeetingCard";
import { MeetingFormDialog } from "./MeetingFormDialog";

type Props = {
  startupRef: string;
  // The viewer's participant key: their user id, or "admin".
  selfKey: string;
  canSchedule: boolean;
  linkFor?: (meeting: MeetingView) => string;
};

// A startup's meetings (those the viewer takes part in, or all of them for the admin), and scheduling a new one.
export function MeetingsPanel({ startupRef, selfKey, canSchedule, linkFor }: Props) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const meetings = useQuery({
    queryKey: ["meetings", "startup", startupRef],
    queryFn: () => meetingsAPI.forStartup(startupRef),
  });
  const candidates = useQuery({
    queryKey: ["meeting-candidates", startupRef],
    queryFn: () => meetingsAPI.candidates(startupRef),
    enabled: canSchedule,
  });

  const all = meetings.data?.meetings ?? [];
  const now = Date.now();
  const isUpcoming = (m: MeetingView) =>
    m.status === "scheduled" && new Date(m.scheduledAt).getTime() + m.durationMinutes * 60_000 >= now;
  const upcoming = all.filter(isUpcoming).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const past = all.filter((m) => !isUpcoming(m));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Meetings</h2>
          <p className="text-sm text-muted-foreground">
            Weekly mentor meetings, check-ins with the incubation centre and team meetings.
          </p>
        </div>
        {canSchedule && (
          <Button onClick={() => setOpen(true)}>
            <CalendarPlus size={16} /> Schedule a meeting
          </Button>
        )}
      </div>
      {meetings.isLoading ? (
        <Loader2 className="mx-auto animate-spin text-primary" />
      ) : meetings.isError ? (
        <p className="text-destructive">{errorMessage(meetings.error)}</p>
      ) : all.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          No meetings yet.{canSchedule ? " Schedule your first one: pick who joins and paste the meeting link." : ""}
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Upcoming</h3>
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
            ) : (
              upcoming.map((m) => <MeetingCard key={m.id} meeting={m} to={linkFor?.(m)} />)
            )}
          </section>
          {past.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Past</h3>
              {past.map((m) => (
                <MeetingCard key={m.id} meeting={m} to={linkFor?.(m)} />
              ))}
            </section>
          )}
        </>
      )}
      <MeetingFormDialog
        open={open}
        onOpenChange={setOpen}
        candidates={candidates.data?.candidates ?? []}
        selfKey={selfKey}
        onSubmit={async (input) => {
          await meetingsAPI.createForStartup(startupRef, input);
          await queryClient.invalidateQueries({ queryKey: ["meetings"] });
        }}
      />
    </div>
  );
}
