import { MAKERSPACE_TIME_ZONE, type MeetingView } from "@makershub/shared";

export const meetingTime = (iso: string, minutes: number) => {
  const start = new Date(iso);
  const end = new Date(start.getTime() + minutes * 60_000);
  const fmt = (d: Date) =>
    d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: MAKERSPACE_TIME_ZONE });
  const weekday = start.toLocaleDateString("en-IN", { weekday: "long", timeZone: MAKERSPACE_TIME_ZONE });
  return `${weekday}, ${fmt(start)} – ${fmt(end)}`;
};

// Live within 15 minutes of its start until it ends.
export const isLive = (meeting: MeetingView, now = Date.now()) => {
  const start = new Date(meeting.scheduledAt).getTime();
  return (
    meeting.status === "scheduled" && now >= start - 15 * 60_000 && now <= start + meeting.durationMinutes * 60_000
  );
};
