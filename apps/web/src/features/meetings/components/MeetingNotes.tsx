import { ACTOR_ROLE_LABELS, type ActorRole, type MeetingView } from "@makershub/shared";
import { Loader2, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const ROLE_TAG_STYLES: Record<ActorRole, string> = {
  founder: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  cofounder: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  member: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  mentor: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  admin: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  applicant: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  partner: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
};

export function RoleTag({ role }: { role: ActorRole }) {
  return (
    <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide", ROLE_TAG_STYLES[role])}>
      {ACTOR_ROLE_LABELS[role]}
    </span>
  );
}

// Notes from a meeting, shared with its participants and the admin. Each note shows who wrote it and their role.
export function MeetingNotes({ meeting, onAdd }: { meeting: MeetingView; onAdd: (body: string) => Promise<unknown> }) {
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    if (!body.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await onAdd(body.trim());
      setBody("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {meeting.notes.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          No notes yet. After the meeting, write down what was discussed and decided.
        </p>
      ) : (
        <ol className="space-y-3">
          {meeting.notes.map((note) => (
            <li key={note.id} className="rounded-xl border bg-card p-3.5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <RoleTag role={note.author.role} />
                <span className="font-semibold">{note.author.name}</span>
                <span className="text-xs text-muted-foreground">{formatDateTime(note.createdAt)}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm">{note.body}</p>
            </li>
          ))}
        </ol>
      )}
      <div className="rounded-xl border bg-card p-3">
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add a note: what was discussed, decisions, next steps…"
          rows={3}
          className="border-0 p-1 shadow-none focus-visible:ring-0"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-xs text-destructive">{error}</span>
          <Button size="sm" onClick={add} disabled={saving || !body.trim()}>
            {saving ? <Loader2 className="animate-spin" size={14} /> : <Send size={14} />} Add note
          </Button>
        </div>
      </div>
    </div>
  );
}
