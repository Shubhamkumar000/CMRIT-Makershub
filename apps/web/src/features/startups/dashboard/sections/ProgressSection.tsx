import {
  addDays,
  makerspaceDateKey,
  MILESTONE_STATUSES,
  type MilestoneInput,
  type MilestoneStatus,
  type MilestoneView,
  type ProgressUpdateInput,
  type ProgressUpdateView,
  type UpdateType,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, CircleDot, Loader2, MessageSquare, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RoleTag } from "@/features/meetings/components/MeetingNotes";
import { errorMessage, formatDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../../api";
import { can, useStartup } from "../context";
import { Empty, Loading, Panel, SectionHeader } from "./common";

type Tab = UpdateType | "milestones";
const TABS: { id: Tab; label: string }[] = [
  { id: "weekly", label: "Weekly updates" },
  { id: "monthly", label: "Monthly reviews" },
  { id: "daily", label: "Daily log" },
  { id: "milestones", label: "Milestones" },
];

const weekLabel = (monday: string) => `Week of ${formatDate(`${monday}T00:00:00+05:30`)}`;
const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const periodLabel = (u: Pick<ProgressUpdateView, "type" | "period">) =>
  u.type === "weekly"
    ? weekLabel(u.period)
    : u.type === "monthly"
      ? monthLabel(u.period)
      : formatDate(`${u.period}T00:00:00+05:30`);

const previousMonths = (current: string, count: number) => {
  const [y, m] = current.split("-").map(Number) as [number, number];
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(Date.UTC(y, m - 1 - i, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
};

const FIELD_LABELS: Record<string, string> = {
  done: "What we did",
  next: "Next",
  blockers: "Blockers",
  hours: "Hours spent",
  summary: "Summary",
  milestones: "Milestones",
  wins: "Wins",
  challenges: "Challenges",
  helpNeeded: "Help needed",
  note: "Note",
};

type Metric = { label: string; value: string };

// --- Writing an update --------------------------------------------------------------------------------------------

function Composer({
  type,
  existing,
  onSaved,
}: {
  type: UpdateType;
  existing: ProgressUpdateView[];
  onSaved: () => void;
}) {
  const { startup, ref } = useStartup();
  const periods = useMemo(() => {
    if (type === "weekly") return Array.from({ length: 6 }, (_, i) => addDays(startup.currentWeek, -7 * i));
    if (type === "monthly") return previousMonths(startup.currentMonth, 4);
    const today = makerspaceDateKey(new Date());
    return Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  }, [type, startup.currentWeek, startup.currentMonth]);
  const [period, setPeriod] = useState(periods[0]!);
  const current = existing.find((u) => u.type === type && u.period === period);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPeriod(periods[0]!);
  }, [periods]);
  useEffect(() => {
    const f = current?.fields ?? {};
    setFields(
      Object.fromEntries(
        Object.entries(f)
          .filter(([, v]) => typeof v === "string" || typeof v === "number")
          .map(([k, v]) => [k, String(v ?? "")]),
      ),
    );
    setMetrics(Array.isArray(f.metrics) ? (f.metrics as Metric[]) : []);
    setError(null);
  }, [current, period, type]);

  const save = useMutation({
    mutationFn: () => {
      const cleanMetrics = metrics.filter((m) => m.label.trim());
      const input = (
        type === "weekly"
          ? {
              type,
              period,
              done: fields.done ?? "",
              next: fields.next ?? "",
              blockers: fields.blockers ?? "",
              hours: fields.hours ? Number(fields.hours) : null,
              metrics: cleanMetrics,
            }
          : type === "monthly"
            ? {
                type,
                period,
                summary: fields.summary ?? "",
                milestones: fields.milestones ?? "",
                wins: fields.wins ?? "",
                challenges: fields.challenges ?? "",
                helpNeeded: fields.helpNeeded ?? "",
                metrics: cleanMetrics,
              }
            : { type, period, note: fields.note ?? "" }
      ) as ProgressUpdateInput;
      return current ? startupsAPI.editUpdate(ref, current.id, input) : startupsAPI.postUpdate(ref, input);
    },
    onSuccess: onSaved,
    onError: (err) => setError(errorMessage(err)),
  });

  const area = (key: string, label: string, placeholder: string, rows = 3) => (
    <div className="space-y-1.5">
      <Label htmlFor={`u-${key}`}>{label}</Label>
      <Textarea
        id={`u-${key}`}
        rows={rows}
        placeholder={placeholder}
        value={fields[key] ?? ""}
        onChange={(e) => setFields((f) => ({ ...f, [key]: e.target.value }))}
      />
    </div>
  );

  return (
    <Panel className="border-primary/20 bg-gradient-to-br from-primary/5 to-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold">
          {current
            ? "Edit update"
            : type === "weekly"
              ? "Post a weekly update"
              : type === "monthly"
                ? "Write a monthly review"
                : "Add to the daily log"}
        </h2>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="h-9 rounded-md border bg-background px-2 text-sm"
          aria-label="Period"
        >
          {periods.map((p) => (
            <option key={p} value={p}>
              {periodLabel({ type, period: p })}
              {existing.some((u) => u.type === type && u.period === p) ? " ✓" : ""}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-4 space-y-4">
        {type === "weekly" && (
          <>
            {area("done", "What did you do this week?", "Built the sensor board, talked to 5 users…")}
            {area("next", "What's next?", "Field test with 3 households…", 2)}
            {area("blockers", "Anything blocking you?", "Waiting for parts, need lab time…", 2)}
            <div className="max-w-[10rem] space-y-1.5">
              <Label htmlFor="u-hours">Hours spent (optional)</Label>
              <Input
                id="u-hours"
                type="number"
                min={0}
                max={168}
                value={fields.hours ?? ""}
                onChange={(e) => setFields((f) => ({ ...f, hours: e.target.value }))}
              />
            </div>
          </>
        )}
        {type === "monthly" && (
          <>
            {area("summary", "How did the month go?", "The big picture…", 4)}
            {area("milestones", "Milestones reached or missed", "", 2)}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {area("wins", "Wins", "", 2)}
              {area("challenges", "Challenges", "", 2)}
            </div>
            {area("helpNeeded", "Help you need from the incubation centre", "", 2)}
          </>
        )}
        {type === "daily" && area("note", "Today", "A line or two about today…", 2)}
        {type !== "daily" && (
          <div className="space-y-2">
            <Label>Key numbers (optional)</Label>
            {metrics.map((metric, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  placeholder="e.g. Active users"
                  value={metric.label}
                  onChange={(e) => setMetrics((m) => m.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                />
                <Input
                  placeholder="e.g. 120"
                  value={metric.value}
                  onChange={(e) => setMetrics((m) => m.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                  className="max-w-[9rem]"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMetrics((m) => m.filter((_, j) => j !== i))}
                  aria-label="Remove"
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            ))}
            {metrics.length < 5 && (
              <Button variant="outline" size="sm" onClick={() => setMetrics((m) => [...m, { label: "", value: "" }])}>
                <Plus size={14} /> Add a number
              </Button>
            )}
          </div>
        )}
        {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        <div className="flex justify-end">
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}
            {current ? "Save changes" : "Post"}
          </Button>
        </div>
      </div>
    </Panel>
  );
}

// --- Reading updates ----------------------------------------------------------------------------------------------

function UpdateCard({ update }: { update: ProgressUpdateView }) {
  const { ref } = useStartup();
  const queryClient = useQueryClient();
  const [comment, setComment] = useState("");
  const [showComments, setShowComments] = useState(update.comments.length > 0);
  const post = useMutation({
    mutationFn: () => startupsAPI.commentOnUpdate(ref, update.id, comment),
    onSuccess: () => {
      setComment("");
      queryClient.invalidateQueries({ queryKey: ["updates", ref] });
    },
  });
  const metrics = Array.isArray(update.fields.metrics) ? (update.fields.metrics as Metric[]) : [];

  return (
    <article className="rounded-2xl border bg-card shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
        <h3 className="font-bold">{periodLabel(update)}</h3>
        <span className="text-xs text-muted-foreground">
          {update.author.name} · {timeAgo(update.createdAt)}
          {update.updatedAt !== update.createdAt ? " · edited" : ""}
        </span>
      </header>
      <div className="space-y-3 px-5 py-4 text-sm">
        {Object.entries(update.fields)
          .filter(([key, value]) => FIELD_LABELS[key] && value !== "" && value !== null)
          .map(([key, value]) => (
            <div key={key}>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{FIELD_LABELS[key]}</p>
              <p className="mt-0.5 whitespace-pre-wrap">{String(value)}</p>
            </div>
          ))}
        {metrics.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {metrics.map((m) => (
              <span key={m.label} className="rounded-xl bg-muted px-3 py-1.5">
                <span className="block text-base font-bold leading-none">{m.value}</span>
                <span className="text-[11px] text-muted-foreground">{m.label}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <footer className="border-t px-5 py-3">
        <button
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
          onClick={() => setShowComments((v) => !v)}
        >
          <MessageSquare size={14} /> {update.comments.length > 0 ? `${update.comments.length} comments` : "Comment"}
        </button>
        {showComments && (
          <div className="mt-3 space-y-3">
            {update.comments.map((c) => (
              <div key={c.id} className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <RoleTag role={c.author.role} />
                  <span className="font-semibold">{c.author.name}</span>
                  <span className="text-xs text-muted-foreground">{timeAgo(c.createdAt)}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
              </div>
            ))}
            <div className="flex gap-2">
              <Input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Write a comment…"
                onKeyDown={(e) => e.key === "Enter" && comment.trim() && post.mutate()}
              />
              <Button
                size="icon"
                onClick={() => post.mutate()}
                disabled={!comment.trim() || post.isPending}
                aria-label="Send comment"
              >
                <Send size={16} />
              </Button>
            </div>
          </div>
        )}
      </footer>
    </article>
  );
}

// --- Milestones ---------------------------------------------------------------------------------------------------

const STATUS_ICON: Record<MilestoneStatus, typeof Circle> = {
  planned: Circle,
  in_progress: CircleDot,
  done: CheckCircle2,
};
const STATUS_LABEL: Record<MilestoneStatus, string> = { planned: "Planned", in_progress: "In progress", done: "Done" };

function MilestoneForm({ initial, onDone }: { initial?: MilestoneView; onDone: () => void }) {
  const { ref } = useStartup();
  const [value, setValue] = useState<MilestoneInput>({
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    targetDate: initial?.targetDate ?? "",
    status: initial?.status ?? "planned",
  });
  const save = useMutation({ mutationFn: () => startupsAPI.saveMilestone(ref, value, initial?.id), onSuccess: onDone });
  return (
    <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
      <Input
        placeholder="Milestone, e.g. First 100 paying users"
        value={value.title}
        onChange={(e) => setValue({ ...value, title: e.target.value })}
      />
      <Textarea
        rows={2}
        placeholder="Details (optional)"
        value={value.description}
        onChange={(e) => setValue({ ...value, description: e.target.value })}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          value={value.targetDate}
          onChange={(e) => setValue({ ...value, targetDate: e.target.value })}
          className="w-auto"
          aria-label="Target date"
        />
        <select
          value={value.status}
          onChange={(e) => setValue({ ...value, status: e.target.value as MilestoneStatus })}
          className="h-10 rounded-md border bg-background px-2 text-sm"
          aria-label="Status"
        >
          {MILESTONE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            Save
          </Button>
        </div>
      </div>
      {save.isError && <p className="text-sm text-destructive">{errorMessage(save.error)}</p>}
    </div>
  );
}

function Milestones() {
  const { ref, role, startup } = useStartup();
  const queryClient = useQueryClient();
  const editable = can(role).editMilestones && startup.status !== "discontinued";
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["milestones", ref], queryFn: () => startupsAPI.milestones(ref) });
  const refresh = () => {
    setEditing(null);
    void queryClient.invalidateQueries({ queryKey: ["milestones", ref] });
  };
  const quickStatus = useMutation({
    mutationFn: (m: MilestoneView) =>
      startupsAPI.saveMilestone(
        ref,
        {
          title: m.title,
          description: m.description,
          targetDate: m.targetDate,
          status: m.status === "done" ? "planned" : m.status === "planned" ? "in_progress" : "done",
        },
        m.id,
      ),
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: (id: string) => startupsAPI.deleteMilestone(ref, id), onSuccess: refresh });
  if (isLoading) return <Loading />;
  const milestones = data?.milestones ?? [];
  return (
    <div className="space-y-3">
      {editable && editing !== "new" && (
        <Button onClick={() => setEditing("new")}>
          <Plus size={16} /> Add a milestone
        </Button>
      )}
      {editing === "new" && <MilestoneForm onDone={refresh} />}
      {milestones.length === 0 && editing !== "new" ? (
        <Empty>No milestones yet. Add the big goals you are working towards.</Empty>
      ) : (
        milestones.map((m) => {
          if (editing === m.id) return <MilestoneForm key={m.id} initial={m} onDone={refresh} />;
          const Icon = STATUS_ICON[m.status];
          return (
            <div key={m.id} className="flex items-start gap-3 rounded-xl border bg-card p-4">
              <button
                type="button"
                disabled={!editable}
                onClick={() => quickStatus.mutate(m)}
                title={editable ? "Change status" : undefined}
                className={cn(
                  "mt-0.5 shrink-0",
                  m.status === "done"
                    ? "text-emerald-500"
                    : m.status === "in_progress"
                      ? "text-amber-500"
                      : "text-muted-foreground",
                )}
              >
                <Icon size={20} />
              </button>
              <div className="min-w-0 flex-1">
                <p className={cn("font-semibold", m.status === "done" && "text-muted-foreground line-through")}>
                  {m.title}
                </p>
                {m.description && (
                  <p className="mt-0.5 whitespace-pre-wrap text-sm text-muted-foreground">{m.description}</p>
                )}
                <p className="mt-1 text-xs text-muted-foreground">
                  {STATUS_LABEL[m.status]}
                  {m.targetDate ? ` · target ${formatDate(`${m.targetDate}T00:00:00+05:30`)}` : ""}
                  {m.doneAt ? ` · done ${formatDate(m.doneAt)}` : ""}
                </p>
              </div>
              {editable && (
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon" onClick={() => setEditing(m.id)} aria-label="Edit">
                    <Pencil size={15} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => window.confirm("Delete this milestone?") && remove.mutate(m.id)}
                    aria-label="Delete"
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

// --- The section --------------------------------------------------------------------------------------------------

export function ProgressSection() {
  const { ref, role, startup, refresh } = useStartup();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("weekly");
  const updates = useQuery({ queryKey: ["updates", ref], queryFn: () => startupsAPI.updates(ref) });
  const canWrite = can(role).writeUpdates && startup.status !== "discontinued";
  const list = (updates.data?.updates ?? []).filter((u) => u.type === tab);

  return (
    <div>
      <SectionHeader
        title="Progress"
        description="A short weekly update and a monthly review keep the incubation centre and your mentors in the loop."
      />
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-muted p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition",
              tab === t.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            {t.id === "weekly" && startup.weeklyUpdateDue && canWrite && (
              <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-500" />
            )}
            {t.id === "monthly" && startup.monthlyUpdateDue && canWrite && (
              <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-500" />
            )}
          </button>
        ))}
      </div>
      {tab === "milestones" ? (
        <Milestones />
      ) : (
        <div className="space-y-5">
          {canWrite && (
            <Composer
              type={tab}
              existing={updates.data?.updates ?? []}
              onSaved={() => {
                void queryClient.invalidateQueries({ queryKey: ["updates", ref] });
                refresh();
              }}
            />
          )}
          {updates.isLoading ? (
            <Loading />
          ) : list.length === 0 ? (
            <Empty>No {TABS.find((t) => t.id === tab)!.label.toLowerCase()} yet.</Empty>
          ) : (
            list.map((u) => <UpdateCard key={u.id} update={u} />)
          )}
        </div>
      )}
    </div>
  );
}
