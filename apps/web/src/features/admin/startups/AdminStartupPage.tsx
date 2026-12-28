import { STARTUP_STATUS_LABELS, type ListedFounder, type StartupStatus, type StartupView } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ExternalLink, FileText, Loader2, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { startupsAPI } from "@/features/startups/api";
import { StartupContext } from "@/features/startups/dashboard/context";
import { SECTIONS } from "@/features/startups/dashboard/sections";
import { BudgetSection } from "@/features/startups/dashboard/sections/BudgetSection";
import { ConnectSection } from "@/features/startups/dashboard/sections/ConnectSection";
import { FeedSection } from "@/features/startups/dashboard/sections/FeedSection";
import { MeetingsSection } from "@/features/startups/dashboard/sections/MeetingsSection";
import { MentorsSection } from "@/features/startups/dashboard/sections/MentorsSection";
import { MessagesSection } from "@/features/startups/dashboard/sections/MessagesSection";
import { OverviewSection } from "@/features/startups/dashboard/sections/OverviewSection";
import { ProgressSection } from "@/features/startups/dashboard/sections/ProgressSection";
import { TeamSection } from "@/features/startups/dashboard/sections/TeamSection";
import { Panel, SectionHeader } from "@/features/startups/dashboard/sections/common";
import { errorMessage, formatDate } from "@/lib/format";
import { apiRequest } from "@/lib/http";
import { FoundersEditor } from "./AddStartupDialog";
import { cn } from "@/lib/utils";

const PANELS: Record<string, () => JSX.Element> = {
  overview: OverviewSection,
  progress: ProgressSection,
  meetings: MeetingsSection,
  mentors: MentorsSection,
  team: TeamSection,
  budget: BudgetSection,
  messages: MessagesSection,
  feed: FeedSection,
  connect: ConnectSection,
};

// Founders shown on the feed until someone joins with an account (startups the admin added).
function ListedFoundersPanel({ startup, onChange }: { startup: StartupView; onChange: (s: StartupView) => void }) {
  const [founders, setFounders] = useState<ListedFounder[]>(
    startup.listedFounders.length ? startup.listedFounders : [{ name: "", kind: "faculty", institution: "" }],
  );
  const save = useMutation({
    mutationFn: () =>
      apiRequest(`/startups/${startup.id}/listed-founders`, {
        method: "PUT",
        body: JSON.stringify({ founders }),
      }) as Promise<{
        startup: StartupView;
      }>,
    onSuccess: ({ startup: s }) => onChange(s),
  });
  return (
    <Panel>
      <h2 className="font-bold">Founders shown on the feed</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Nobody has joined this startup's dashboard yet. Invite the founder from the Team tab; until then these names are
        shown.
      </p>
      <div className="mt-3">
        <FoundersEditor founders={founders} onChange={setFounders} />
      </div>
      <div className="mt-3 flex justify-end">
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          <Save size={16} /> Save founders
        </Button>
      </div>
      {save.isError && <p className="mt-2 text-sm text-destructive">{errorMessage(save.error)}</p>}
    </Panel>
  );
}

// Admin-only: notes, graduation / discontinuation, and the founder's request to discontinue.
function ManagePanel({ startup, onChange }: { startup: StartupView; onChange: (s: StartupView) => void }) {
  const [notes, setNotes] = useState(startup.adminNotes ?? "");
  const [reason, setReason] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  useEffect(() => setNotes(startup.adminNotes ?? ""), [startup.adminNotes]);
  const saveNotes = useMutation({
    mutationFn: () => startupsAPI.saveAdminNotes(startup.id, notes),
    onSuccess: ({ startup: s }) => onChange(s),
  });
  const setStatus = useMutation({
    mutationFn: (status: StartupStatus) => startupsAPI.setStatus(startup.id, status, reason),
    onSuccess: ({ startup: s }) => {
      setReason("");
      onChange(s);
    },
  });
  const decide = useMutation({
    mutationFn: (approve: boolean) => startupsAPI.decideDiscontinue(startup.id, approve, decisionNote),
    onSuccess: ({ startup: s }) => onChange(s),
  });

  return (
    <div className="space-y-6">
      <SectionHeader title="Manage" description="Only admins see this." />
      {startup.discontinueRequest && (
        <Panel className="border-rose-200 bg-rose-50 dark:bg-rose-950/30">
          <h2 className="flex items-center gap-2 font-bold text-rose-800 dark:text-rose-200">
            <AlertTriangle size={18} /> {startup.discontinueRequest.requestedBy} asked to discontinue the startup
          </h2>
          <p className="mt-2 whitespace-pre-wrap text-sm">“{startup.discontinueRequest.reason}”</p>
          <p className="mt-1 text-xs text-muted-foreground">{formatDate(startup.discontinueRequest.requestedAt)}</p>
          <Input
            className="mt-3 bg-background"
            placeholder="Note to the team (optional)"
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
          />
          <div className="mt-3 flex gap-2">
            <Button variant="destructive" onClick={() => decide.mutate(true)} disabled={decide.isPending}>
              Approve and discontinue
            </Button>
            <Button variant="outline" onClick={() => decide.mutate(false)} disabled={decide.isPending}>
              Decline
            </Button>
          </div>
        </Panel>
      )}
      <Panel>
        <h2 className="font-bold">Status</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Now <span className="font-semibold text-foreground">{STARTUP_STATUS_LABELS[startup.status]}</span>
          {startup.statusReason ? ` (“${startup.statusReason}”)` : ""}. Alumni stay on the feed; discontinued startups
          leave it and their dashboard becomes read-only.
        </p>
        <Input
          className="mt-3"
          placeholder="Reason (shown to the team)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {(["incubating", "graduated", "discontinued"] as StartupStatus[])
            .filter((s) => s !== startup.status)
            .map((s) => (
              <Button
                key={s}
                variant={s === "discontinued" ? "destructive" : "outline"}
                onClick={() =>
                  window.confirm(`Mark ${startup.name} as ${STARTUP_STATUS_LABELS[s].toLowerCase()}?`) &&
                  setStatus.mutate(s)
                }
                disabled={setStatus.isPending}
              >
                {s === "graduated" ? "Graduate (alumni)" : s === "discontinued" ? "Discontinue" : "Back to incubating"}
              </Button>
            ))}
        </div>
        {setStatus.isError && <p className="mt-2 text-sm text-destructive">{errorMessage(setStatus.error)}</p>}
      </Panel>
      {!startup.hasFounderAccount && <ListedFoundersPanel startup={startup} onChange={onChange} />}
      <Panel>
        <h2 className="font-bold">Admin notes</h2>
        <Textarea
          className="mt-3"
          rows={6}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Private notes about this startup"
        />
        <div className="mt-3 flex justify-end">
          <Button
            onClick={() => saveNotes.mutate()}
            disabled={saveNotes.isPending || notes === (startup.adminNotes ?? "")}
          >
            <Save size={16} /> Save notes
          </Button>
        </div>
      </Panel>
      {startup.applicationId && (
        <Button asChild variant="outline">
          <Link to={`/admin/applications/${startup.applicationId}`}>
            <FileText size={16} /> Original application and AI summary
          </Link>
        </Button>
      )}
    </div>
  );
}

export default function AdminStartupPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["admin", "startup", id], queryFn: () => startupsAPI.get(id) });
  const tab = params.get("tab") ?? "overview";

  if (query.isLoading) return <Loader2 className="mx-auto mt-16 animate-spin text-primary" />;
  if (query.isError || !query.data) return <p className="text-destructive">{errorMessage(query.error)}</p>;
  const startup = query.data.startup;
  const setStartup = (s: StartupView) => queryClient.setQueryData(["admin", "startup", id], { startup: s });
  const tabs = [
    ...SECTIONS.filter((s) => s.path !== "settings").map((s) => ({
      id: s.path || "overview",
      label: s.label === "Incubation centre" ? "Messages" : s.label,
      badge: s.badge?.(startup),
    })),
    { id: "manage", label: "Manage", badge: startup.discontinueRequest ? "!" : null },
  ];
  const Panel = PANELS[tab];

  return (
    <StartupContext.Provider
      value={{
        startup,
        ref: startup.id,
        role: "admin",
        basePath: `/admin/startups/${startup.id}`,
        sectionLink: (section: string) => `/admin/startups/${startup.id}?tab=${section || "overview"}`,
        refresh: () => queryClient.invalidateQueries({ queryKey: ["admin", "startup", id] }),
        setStartup,
      }}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/admin/startups"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft size={16} /> Startups
          </Link>
          {startup.feedStatus === "live" && !startup.feedHidden && (
            <Link
              to={`/startups/${startup.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              Public page <ExternalLink size={14} />
            </Link>
          )}
        </div>
        <nav className="flex gap-1 overflow-x-auto rounded-xl border bg-card p-1" aria-label="Startup sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setParams({ tab: t.id }, { replace: true })}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold",
                tab === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {t.label}
              {t.badge ? (
                <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-amber-950">{t.badge}</span>
              ) : null}
            </button>
          ))}
        </nav>
        {tab === "manage" ? (
          <ManagePanel startup={startup} onChange={setStartup} />
        ) : Panel ? (
          <Panel />
        ) : (
          <OverviewSection />
        )}
      </div>
    </StartupContext.Provider>
  );
}
