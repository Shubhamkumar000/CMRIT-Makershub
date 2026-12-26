import {
  BUSINESS_STATUS_LABELS,
  MSME_SUPPORT_OPTIONS,
  SUPPORT_REQUEST_PRIORITIES,
  SUPPORT_REQUEST_STATUSES,
  SUPPORT_REQUEST_STATUS_LABELS,
  type BusinessView,
  type MsmeSupportOption,
  type SupportRequestPriority,
  type SupportRequestStatus,
  type SupportRequestView,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Loader2,
  MessageSquare,
  PackageCheck,
  Plus,
  Save,
  Send,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MeetingCard } from "@/features/meetings/components/MeetingCard";
import { MeetingFormDialog } from "@/features/meetings/components/MeetingFormDialog";
import { Empty, Loading, Panel, SectionHeader } from "@/features/startups/dashboard/sections/common";
import { errorMessage, formatDate, formatDateTime, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { msmeAPI } from "../api";
import { useBusiness } from "./context";

const STATUS_STYLE: Record<SupportRequestStatus, string> = {
  requested: "bg-amber-100 text-amber-800",
  approved: "bg-sky-100 text-sky-800",
  in_progress: "bg-indigo-100 text-indigo-800",
  completed: "bg-emerald-100 text-emerald-800",
  declined: "bg-rose-100 text-rose-800",
};
export function RequestStatus({ status }: { status: SupportRequestStatus }) {
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", STATUS_STYLE[status])}>
      {SUPPORT_REQUEST_STATUS_LABELS[status]}
    </span>
  );
}

// --- Overview ---------------------------------------------------------------------------------------------------

export function BusinessOverview() {
  const { business, sectionLink, side } = useBusiness();
  const requests = useQuery({ queryKey: ["biz-requests", business.id], queryFn: () => msmeAPI.requests(business.id) });
  const meetings = useQuery({ queryKey: ["biz-meetings", business.id], queryFn: () => msmeAPI.meetings(business.id) });
  const list = requests.data?.requests ?? [];
  const next = (meetings.data?.meetings ?? [])
    .filter(
      (m) => m.status === "scheduled" && new Date(m.scheduledAt).getTime() + m.durationMinutes * 60_000 > Date.now(),
    )
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0];
  const stats = [
    {
      label: "Open requests",
      value: list.filter((r) => ["requested", "approved", "in_progress"].includes(r.status)).length,
    },
    { label: "Completed", value: list.filter((r) => r.status === "completed").length },
    { label: "Partner since", value: formatDate(business.onboardedAt) },
  ];
  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b3b4a] via-primary to-cyan-600 p-6 text-white shadow-lg sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-white/75">
          {side === "admin" ? "MSME partner" : "Welcome back"}
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{business.businessName}</h1>
        <p className="mt-1 text-white/85">
          {business.industry} · {business.city} · {BUSINESS_STATUS_LABELS[business.status]}
        </p>
        <div className="mt-6 grid grid-cols-3 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl bg-white/10 p-3 backdrop-blur-sm">
              <p className="text-xl font-extrabold sm:text-2xl">{s.value}</p>
              <p className="text-xs text-white/75">{s.label}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">Latest requests</h2>
            <Link to={sectionLink("requests")} className="text-sm font-semibold text-primary hover:underline">
              All requests
            </Link>
          </div>
          {list.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              No requests yet.{" "}
              {side === "business" && (
                <Link to={sectionLink("requests")} className="font-semibold text-primary hover:underline">
                  Ask for lab access, experts or interns
                </Link>
              )}
            </div>
          ) : (
            <ul className="space-y-2">
              {list.slice(0, 4).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">{r.title}</span>
                  <RequestStatus status={r.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">Next meeting</h2>
            <Link to={sectionLink("meetings")} className="text-sm font-semibold text-primary hover:underline">
              All meetings
            </Link>
          </div>
          {next ? (
            <MeetingCard meeting={next} compact />
          ) : (
            <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
          )}
        </Panel>
      </div>
      {side === "business" && (
        <Link
          to={sectionLink("messages")}
          className="flex items-center justify-between rounded-2xl border bg-card p-4 shadow-sm transition hover:shadow-md"
        >
          <span className="flex items-center gap-3">
            <MessageSquare className="text-primary" />
            <span>
              <span className="block font-semibold">Questions? Write to the incubation centre</span>
              <span className="text-sm text-muted-foreground">
                {business.unreadMessages > 0
                  ? `${business.unreadMessages} new messages`
                  : "We usually reply within a day."}
              </span>
            </span>
          </span>
          <ArrowRight />
        </Link>
      )}
    </div>
  );
}

// --- Support requests ------------------------------------------------------------------------------------------

function RequestCard({ request }: { request: SupportRequestView }) {
  const { business, side } = useBusiness();
  const queryClient = useQueryClient();
  const [comment, setComment] = useState("");
  const [open, setOpen] = useState(request.status === "requested" && side === "admin");
  const [status, setStatus] = useState<SupportRequestStatus>(request.status);
  const [message, setMessage] = useState("");
  const [provided, setProvided] = useState(request.provided);
  const [assignedTo, setAssignedTo] = useState(request.assignedTo);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["biz-requests", business.id] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "support"] });
  };
  const post = useMutation({
    mutationFn: () => msmeAPI.commentOnRequest(business.id, request.id, comment),
    onSuccess: () => {
      setComment("");
      refresh();
    },
  });
  const update = useMutation({
    mutationFn: () => msmeAPI.updateRequest(business.id, request.id, { status, message, provided, assignedTo }),
    onSuccess: () => {
      setMessage("");
      refresh();
    },
  });

  return (
    <article className="rounded-2xl border bg-card shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full flex-wrap items-start justify-between gap-3 p-4 text-left"
      >
        <div className="min-w-0">
          <p className="text-xs font-semibold text-primary">
            {request.category} · {request.priority} priority
            {request.neededBy ? ` · needed by ${formatDate(`${request.neededBy}T00:00:00+05:30`)}` : ""}
          </p>
          <p className="mt-0.5 font-bold">{request.title}</p>
          <p className="text-xs text-muted-foreground">
            Asked {timeAgo(request.createdAt)}
            {request.assignedTo ? ` · with ${request.assignedTo}` : ""}
          </p>
        </div>
        <RequestStatus status={request.status} />
      </button>
      {open && (
        <div className="space-y-4 border-t px-4 pb-4 pt-3">
          <p className="whitespace-pre-wrap text-sm">{request.description}</p>
          {request.provided && (
            <p className="flex gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
              <PackageCheck size={16} className="mt-0.5 shrink-0" />{" "}
              <span>
                <span className="font-semibold">Provided:</span> {request.provided}
              </span>
            </p>
          )}
          {request.history
            .filter((h) => h.message)
            .map((h, i) => (
              <div key={i} className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
                <p className="whitespace-pre-wrap">{h.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {h.by} · {formatDateTime(h.at)}
                </p>
              </div>
            ))}
          {request.comments.map((c) => (
            <div
              key={c.id}
              className={cn("rounded-lg px-3 py-2 text-sm", c.author.role === "admin" ? "bg-primary/5" : "bg-muted/60")}
            >
              <p className="text-xs font-semibold">{c.author.name}</p>
              <p className="whitespace-pre-wrap">{c.body}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{timeAgo(c.createdAt)}</p>
            </div>
          ))}
          <div className="flex gap-2">
            <Input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Write a message about this request…"
              onKeyDown={(e) => e.key === "Enter" && comment.trim() && post.mutate()}
            />
            <Button size="icon" onClick={() => post.mutate()} disabled={!comment.trim()} aria-label="Send">
              <Send size={16} />
            </Button>
          </div>
          {side === "admin" && (
            <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
              <p className="text-sm font-bold">Decide</p>
              <div className="flex flex-wrap gap-1.5">
                {SUPPORT_REQUEST_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-semibold",
                      status === s ? "border-primary bg-primary text-primary-foreground" : "bg-card",
                    )}
                  >
                    {SUPPORT_REQUEST_STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  placeholder="Who handles it (e.g. Dr. Rao, Fab lab)"
                />
                <Input
                  value={provided}
                  onChange={(e) => setProvided(e.target.value)}
                  placeholder="What was provided (e.g. 6 hrs on 3D printer)"
                />
              </div>
              <Textarea
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Message to the business (optional)"
              />
              <Button size="sm" onClick={() => update.mutate()} disabled={update.isPending}>
                <Save size={14} /> Save
              </Button>
              {update.isError && <p className="text-xs text-destructive">{errorMessage(update.error)}</p>}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function NewRequestDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { business } = useBusiness();
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<MsmeSupportOption>("Lab & equipment access");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [neededBy, setNeededBy] = useState("");
  const [priority, setPriority] = useState<SupportRequestPriority>("medium");
  const create = useMutation({
    mutationFn: () => msmeAPI.createRequest(business.id, { category, title, description, neededBy, priority }),
    onSuccess: () => {
      onOpenChange(false);
      setTitle("");
      setDescription("");
      void queryClient.invalidateQueries({ queryKey: ["biz-requests", business.id] });
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ask for support</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>What do you need?</Label>
            <div className="flex flex-wrap gap-1.5">
              {MSME_SUPPORT_OPTIONS.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setCategory(o)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-semibold",
                    category === o ? "border-primary bg-primary text-primary-foreground" : "",
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-title">Title</Label>
            <Input
              id="r-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. 3D print a fixture prototype"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-desc">Details</Label>
            <Textarea
              id="r-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What exactly you need, how much, and any specifications"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="r-date">Needed by (optional)</Label>
              <Input id="r-date" type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-pri">Priority</Label>
              <select
                id="r-pri"
                value={priority}
                onChange={(e) => setPriority(e.target.value as SupportRequestPriority)}
                className="h-10 w-full rounded-md border bg-background px-2 text-sm capitalize"
              >
                {SUPPORT_REQUEST_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {create.isError && <p className="text-sm text-destructive">{errorMessage(create.error)}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />} Send for approval
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BusinessRequests() {
  const { business, side } = useBusiness();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["biz-requests", business.id],
    queryFn: () => msmeAPI.requests(business.id),
  });
  const requests = data?.requests ?? [];
  const used = requests.filter((r) => r.provided);
  const active = business.status === "active";
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Support requests"
        description={
          side === "admin"
            ? "Approve requests and record what the centre provided."
            : "Ask for lab access, experts, interns or guidance. The incubation centre approves each request."
        }
        actions={
          active && (
            <Button onClick={() => setOpen(true)}>
              <Plus size={16} /> New request
            </Button>
          )
        }
      />
      {used.length > 0 && (
        <Panel>
          <h2 className="flex items-center gap-2 font-bold">
            <PackageCheck size={18} className="text-emerald-600" /> Resources used
          </h2>
          <ul className="mt-3 divide-y text-sm">
            {used.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">{r.provided}</span>
                  <span className="text-muted-foreground"> · {r.category}</span>
                </span>
                <span className="text-xs text-muted-foreground">{formatDate(r.updatedAt)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {isLoading ? (
        <Loading />
      ) : requests.length === 0 ? (
        <Empty>No requests yet.</Empty>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <RequestCard key={r.id} request={r} />
          ))}
        </div>
      )}
      <NewRequestDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

// --- Meetings ---------------------------------------------------------------------------------------------------

export function BusinessMeetings() {
  const { business } = useBusiness();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["biz-meetings", business.id],
    queryFn: () => msmeAPI.meetings(business.id),
  });
  const meetings = data?.meetings ?? [];
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Meetings"
        description="Meetings between your business and the incubation centre, with shared notes."
        actions={
          business.ownerJoined &&
          business.status !== "closed" && (
            <Button onClick={() => setOpen(true)}>
              <CalendarPlus size={16} /> Schedule a meeting
            </Button>
          )
        }
      />
      {isLoading ? (
        <Loading />
      ) : meetings.length === 0 ? (
        <Empty>No meetings yet.</Empty>
      ) : (
        <div className="space-y-3">
          {meetings.map((m) => (
            <MeetingCard key={m.id} meeting={m} />
          ))}
        </div>
      )}
      <MeetingFormDialog
        open={open}
        onOpenChange={setOpen}
        defaultTitle={`Meeting with ${business.businessName}`}
        description="The business and the incubation centre get the details in the app and by email."
        onSubmit={async (input) => {
          await msmeAPI.createMeeting(business.id, input);
          await queryClient.invalidateQueries({ queryKey: ["biz-meetings", business.id] });
        }}
      />
    </div>
  );
}

// --- Messages ---------------------------------------------------------------------------------------------------

export function BusinessMessages() {
  const { business, side, refresh } = useBusiness();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["biz-messages", business.id],
    queryFn: () => msmeAPI.messages(business.id),
    refetchInterval: 20_000,
  });
  const messages = data?.messages ?? [];
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
    if (messages.length) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);
  const send = useMutation({
    mutationFn: () => msmeAPI.sendMessage(business.id, body.trim()),
    onSuccess: () => {
      setBody("");
      void queryClient.invalidateQueries({ queryKey: ["biz-messages", business.id] });
    },
  });
  return (
    <div>
      <SectionHeader title={side === "admin" ? `Messages with ${business.businessName}` : "Incubation centre"} />
      <div className="flex h-[calc(100dvh-15rem)] min-h-[420px] flex-col overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex-1 space-y-3 overflow-y-auto bg-muted/30 p-4 sm:p-6">
          {isLoading ? (
            <Loading />
          ) : messages.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">No messages yet.</p>
          ) : (
            messages.map((m) => {
              const mine = m.side === side;
              return (
                <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm sm:max-w-[70%]",
                      mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-card",
                    )}
                  >
                    {!mine && <p className="mb-0.5 text-xs font-semibold">{m.authorName}</p>}
                    <p className="whitespace-pre-wrap text-sm">{m.body}</p>
                    <p
                      className={cn(
                        "mt-1 text-right text-[10px]",
                        mine ? "text-primary-foreground/70" : "text-muted-foreground",
                      )}
                    >
                      {formatDateTime(m.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottom} />
        </div>
        <div className="flex items-end gap-2 border-t p-3">
          <Textarea
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a message…"
            className="min-h-[44px] resize-none"
          />
          <Button
            onClick={() => send.mutate()}
            disabled={!body.trim() || send.isPending}
            size="icon"
            className="h-11 w-11 shrink-0"
            aria-label="Send"
          >
            <Send size={18} />
          </Button>
        </div>
      </div>
    </div>
  );
}

// --- Business details ------------------------------------------------------------------------------------------

const EDITABLE: { key: keyof BusinessView; label: string; admin?: boolean }[] = [
  { key: "businessName", label: "Business name", admin: true },
  { key: "udyamNumber", label: "Udyam number", admin: true },
  { key: "contactName", label: "Contact name" },
  { key: "designation", label: "Role" },
  { key: "email", label: "Email", admin: true },
  { key: "phone", label: "Phone" },
  { key: "industry", label: "Industry" },
  { key: "productsServices", label: "Products or services" },
  { key: "website", label: "Website" },
  { key: "gstin", label: "GSTIN" },
  { key: "city", label: "City" },
  { key: "address", label: "Address" },
];

export function BusinessProfile() {
  const { business, side, setBusiness } = useBusiness();
  const [values, setValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setValues(
      Object.fromEntries([
        ...EDITABLE.map((f) => [f.key, String(business[f.key] ?? "")]),
        ["description", business.description],
      ]),
    );
  }, [business]);
  const save = useMutation({
    mutationFn: () => {
      const changed = Object.fromEntries(
        Object.entries(values).filter(([k, v]) => String(business[k as keyof BusinessView] ?? "") !== v),
      );
      return msmeAPI.update(business.id, changed);
    },
    onSuccess: ({ business: b }) => {
      setBusiness(b);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });
  const facts: [string, string][] = [
    ["Reference", business.reference],
    ["Organisation", business.organisationType ?? "—"],
    ["Category", business.enterpriseCategory ?? "—"],
    ["Activity", business.majorActivity ?? "—"],
    ["Employees", business.employees ?? "—"],
    ["Turnover", business.turnover ?? "—"],
    ["Started", business.yearEstablished ? String(business.yearEstablished) : "—"],
    ["State", business.state || "—"],
  ];
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Business details"
        description={
          side === "business"
            ? "Keep these up to date. To change the business name, Udyam number or email, message the incubation centre."
            : undefined
        }
      />
      <Panel>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {EDITABLE.filter((f) => !f.admin || side === "admin").map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={`b-${f.key}`}>{f.label}</Label>
              <Input
                id={`b-${f.key}`}
                value={values[f.key] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="b-desc">About the business</Label>
          <Textarea
            id="b-desc"
            rows={4}
            value={values.description ?? ""}
            onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
          />
        </div>
        {save.isError && <p className="text-sm text-destructive">{errorMessage(save.error)}</p>}
        <div className="flex items-center justify-end gap-3">
          {saved && (
            <span className="flex items-center gap-1 text-sm text-emerald-600">
              <CheckCircle2 size={15} /> Saved
            </span>
          )}
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            <Save size={16} /> Save
          </Button>
        </div>
      </Panel>
    </div>
  );
}
