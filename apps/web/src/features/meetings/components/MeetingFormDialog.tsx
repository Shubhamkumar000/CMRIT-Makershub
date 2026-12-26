import {
  ACTOR_ROLE_LABELS,
  makerspaceDateKey,
  makerspaceTime,
  type CreateMeetingInput,
  type MeetingCandidate,
  type MeetingView,
} from "@makershub/shared";
import { Loader2, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // People who can be invited (the scheduler is always included). Omit when the participants are fixed.
  candidates?: MeetingCandidate[];
  selfKey?: string;
  existing?: MeetingView | null;
  defaultTitle?: string;
  onSubmit: (input: Partial<CreateMeetingInput>) => Promise<unknown>;
  description?: string;
};

const DURATIONS = [15, 30, 45, 60, 90, 120];

// Schedule (or change) a meeting: when, who, and the Google Meet / Zoom link. "Send" notifies and emails everyone.
export function MeetingFormDialog({
  open,
  onOpenChange,
  candidates,
  selfKey,
  existing,
  defaultTitle,
  onSubmit,
  description,
}: Props) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("16:00");
  const [duration, setDuration] = useState(30);
  const [mode, setMode] = useState<"online" | "in_person">("online");
  const [link, setLink] = useState("");
  const [location, setLocation] = useState("");
  const [agenda, setAgenda] = useState("");
  const [participants, setParticipants] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (existing) {
      const at = new Date(existing.scheduledAt);
      setTitle(existing.title);
      setDate(makerspaceDateKey(at));
      setTime(makerspaceTime(at));
      setDuration(existing.durationMinutes);
      setMode(existing.mode);
      setLink(existing.link);
      setLocation(existing.location);
      setAgenda(existing.agenda);
      setParticipants(existing.participants.map((p) => p.key).filter((k) => k !== selfKey));
    } else {
      setTitle(defaultTitle ?? "");
      setDate(makerspaceDateKey(new Date(Date.now() + 24 * 3600_000)));
      setTime("16:00");
      setDuration(30);
      setMode("online");
      setLink("");
      setLocation("");
      setAgenda("");
      setParticipants([]);
    }
  }, [open, existing, defaultTitle, selfKey]);

  const others = (candidates ?? []).filter((c) => c.key !== selfKey);

  const submit = async () => {
    setError(null);
    if (candidates && participants.length === 0) return setError("Choose who joins the meeting.");
    if (!date || !time) return setError("Choose a date and time.");
    setSaving(true);
    try {
      await onSubmit({
        title,
        scheduledAt: `${date}T${time}:00+05:30`,
        durationMinutes: duration,
        mode,
        link: mode === "online" ? link.trim() : "",
        location: mode === "in_person" ? location : "",
        agenda,
        participants: candidates ? participants : ["admin"],
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the meeting");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? "Change meeting" : "Schedule a meeting"}</DialogTitle>
          <DialogDescription>
            {description ?? "Everyone you add gets the details in the app and by email."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="m-title">Title</Label>
            <Input
              id="m-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekly mentor sync"
            />
          </div>
          <div className="grid grid-cols-[1fr_auto_auto] gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="m-date">Date</Label>
              <Input id="m-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-time">Time</Label>
              <Input id="m-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-dur">Length</Label>
              <select
                id="m-dur"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="h-10 rounded-md border bg-background px-2 text-sm"
              >
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d < 60 ? `${d} min` : `${d / 60} h`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {candidates && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Who joins</legend>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {others.map((c) => (
                  <label
                    key={c.key}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors",
                      participants.includes(c.key) ? "border-primary bg-primary/5" : "hover:bg-muted",
                    )}
                  >
                    <Checkbox
                      checked={participants.includes(c.key)}
                      onCheckedChange={(v) =>
                        setParticipants((prev) => (v ? [...prev, c.key] : prev.filter((k) => k !== c.key)))
                      }
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{c.name}</span>
                      <span className="text-xs text-muted-foreground">{ACTOR_ROLE_LABELS[c.role]}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <div className="space-y-2">
            <div className="inline-flex rounded-lg border p-0.5 text-sm">
              {(["online", "in_person"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={cn(
                    "rounded-md px-3 py-1.5 font-medium",
                    mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                  )}
                >
                  {m === "online" ? "Online" : "In person"}
                </button>
              ))}
            </div>
            {mode === "online" ? (
              <Input
                aria-label="Meeting link"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="Paste the Google Meet or Zoom link (you can add it later)"
              />
            ) : (
              <Input
                aria-label="Place"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Incubation centre, meeting room 2"
              />
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-agenda">Agenda (optional)</Label>
            <Textarea id="m-agenda" rows={2} value={agenda} onChange={(e) => setAgenda(e.target.value)} />
          </div>
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />} Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
