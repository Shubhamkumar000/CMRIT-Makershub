import { MENTORSHIP_STATE_LABELS, type MentorshipView, type MentorView } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Loader2, Send, Sparkles, UserRoundX } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { mentorsAPI } from "@/features/mentors/api";
import { errorMessage, formatDate } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../../api";
import { can, useStartup } from "../context";
import { Empty, Loading, Panel, SectionHeader } from "./common";

export function MentorAvatar({ mentor, size = 48 }: { mentor: Pick<MentorView, "name" | "photo">; size?: number }) {
  return mentor.photo ? (
    <img
      src={imageUrl(mentor.photo, size * 2)}
      alt=""
      style={{ width: size, height: size }}
      className="shrink-0 rounded-full object-cover"
    />
  ) : (
    <div
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-500 font-bold text-white"
    >
      {mentor.name.replace(/^(Dr\.|Prof\.)\s*/i, "").slice(0, 1)}
    </div>
  );
}

function MentorCard({
  mentor,
  reason,
  state,
  onRequest,
}: {
  mentor: MentorView;
  reason?: string;
  state?: MentorshipView["state"];
  onRequest?: () => void;
}) {
  return (
    <div className="flex h-full flex-col rounded-2xl border bg-card p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-start gap-3">
        <MentorAvatar mentor={mentor} />
        <div className="min-w-0">
          <p className="font-bold leading-tight">{mentor.name}</p>
          <p className="text-sm text-muted-foreground">
            {mentor.designation}
            {mentor.department ? `, ${mentor.department}` : ""}
          </p>
        </div>
      </div>
      {reason && (
        <p className="mt-3 flex gap-2 rounded-xl bg-violet-50 p-3 text-sm text-violet-900 dark:bg-violet-950/40 dark:text-violet-100">
          <Sparkles size={16} className="mt-0.5 shrink-0" /> {reason}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {mentor.expertise.map((area) => (
          <span key={area} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
            {area}
          </span>
        ))}
      </div>
      {mentor.bio && <p className="mt-3 line-clamp-3 text-sm text-muted-foreground">{mentor.bio}</p>}
      {mentor.pastWork && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-medium text-primary">Past work</summary>
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{mentor.pastWork}</p>
        </details>
      )}
      {mentor.links.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {mentor.links.map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              {l.label} <ExternalLink size={11} />
            </a>
          ))}
        </div>
      )}
      <div className="mt-auto pt-4">
        {state === "accepted" ? (
          <span className="text-sm font-semibold text-emerald-600">Your mentor</span>
        ) : state === "requested" ? (
          <span className="text-sm font-semibold text-amber-600">Request sent</span>
        ) : !mentor.hasSpace ? (
          <span className="text-sm text-muted-foreground">Not taking new startups</span>
        ) : onRequest ? (
          <Button size="sm" onClick={onRequest}>
            <Send size={14} /> Send request
          </Button>
        ) : null}
      </div>
    </div>
  );
}

// "What do you want from a mentor?": suggestions below are matched against it (and against what the startup does).
function MentorNeeds() {
  const { ref, startup, role, setStartup } = useStartup();
  const queryClient = useQueryClient();
  const [text, setText] = useState(startup.mentorNeeds ?? "");
  const save = useMutation({
    mutationFn: () => startupsAPI.saveMentorNeeds(ref, text.trim()),
    onSuccess: ({ startup: s }) => {
      setStartup(s);
      void queryClient.invalidateQueries({ queryKey: ["mentor-matches", ref] });
      toast({ title: "Saved", description: "Suggestions below are updated." });
    },
    onError: (error) => toast({ title: "Could not save", description: errorMessage(error), variant: "destructive" }),
  });
  if (role === "mentor") return null;
  const changed = text.trim() !== (startup.mentorNeeds ?? "");
  return (
    <Panel className="space-y-2">
      <Label htmlFor="mentor-needs" className="font-semibold">
        What do you want from a mentor?
      </Label>
      <Textarea
        id="mentor-needs"
        rows={3}
        maxLength={1000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. Help preparing for investors, and advice on manufacturing our first 100 units"
      />
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">We use this to suggest the mentors whose expertise fits best.</p>
        <Button size="sm" disabled={!changed || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving..." : "Save"}
        </Button>
      </div>
    </Panel>
  );
}

export function MentorsSection() {
  const { ref, role, startup, refresh } = useStartup();
  const rights = can(role);
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<MentorView | null>(null);
  const [note, setNote] = useState("");
  const [showAll, setShowAll] = useState(false);

  const mentorships = useQuery({ queryKey: ["mentorships", ref], queryFn: () => mentorsAPI.mentorships(ref) });
  const matches = useQuery({
    queryKey: ["mentor-matches", ref],
    queryFn: () => mentorsAPI.matches(ref),
    enabled: role !== "mentor",
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 5000 : false),
  });
  const all = useQuery({
    queryKey: ["mentors", ref],
    queryFn: () => mentorsAPI.forStartup(ref),
    enabled: showAll && role !== "mentor",
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["mentorships", ref] });
    void queryClient.invalidateQueries({ queryKey: ["mentor-matches", ref] });
    refresh();
  };
  const request = useMutation({
    mutationFn: () => mentorsAPI.request(ref, target!.id, note),
    onSuccess: () => {
      setTarget(null);
      setNote("");
      refreshAll();
    },
  });
  const withdraw = useMutation({ mutationFn: (id: string) => mentorsAPI.withdraw(ref, id), onSuccess: refreshAll });
  const end = useMutation({ mutationFn: (id: string) => mentorsAPI.end(ref, id, ""), onSuccess: refreshAll });

  const list = mentorships.data?.mentorships ?? [];
  const stateOf = (mentorId: string) =>
    list.find((m) => m.mentor.id === mentorId && (m.state === "requested" || m.state === "accepted"))?.state;
  const current = list.filter((m) => m.state === "accepted");
  const pending = list.filter((m) => m.state === "requested");
  const past = list.filter((m) => m.state === "declined" || m.state === "ended" || m.state === "withdrawn");
  const canRequest = rights.requestMentors && startup.status !== "discontinued";

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Mentors"
        description="Faculty from CMRIT who can guide you. Once a mentor accepts, meet them every week and keep notes in Meetings."
      />
      <MentorNeeds />

      {mentorships.isLoading ? (
        <Loading />
      ) : (
        <>
          {current.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Your mentors</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {current.map((m) => (
                  <Panel key={m.id} className="flex items-center gap-4">
                    <MentorAvatar mentor={m.mentor} size={56} />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{m.mentor.name}</p>
                      <p className="text-sm text-muted-foreground">{m.mentor.designation}</p>
                      <p className="text-xs text-muted-foreground">Since {formatDate(m.respondedAt ?? m.createdAt)}</p>
                    </div>
                    {(rights.requestMentors || rights.isAdmin) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        title="End mentorship"
                        onClick={() => window.confirm(`End mentorship with ${m.mentor.name}?`) && end.mutate(m.id)}
                      >
                        <UserRoundX size={18} />
                      </Button>
                    )}
                  </Panel>
                ))}
              </div>
            </section>
          )}
          {pending.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Waiting for an answer
              </h2>
              {pending.map((m) => (
                <Panel key={m.id} className="flex flex-wrap items-center gap-4">
                  <MentorAvatar mentor={m.mentor} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{m.mentor.name}</p>
                    <p className="line-clamp-1 text-sm text-muted-foreground">"{m.note}"</p>
                  </div>
                  {rights.requestMentors && (
                    <Button variant="outline" size="sm" onClick={() => withdraw.mutate(m.id)}>
                      Withdraw
                    </Button>
                  )}
                </Panel>
              ))}
            </section>
          )}
        </>
      )}

      {role !== "mentor" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Sparkles size={18} className="text-violet-500" /> Recommended for {startup.name}
            </h2>
            {matches.data?.status === "pending" && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 size={13} className="animate-spin" /> Finding the best matches…
              </span>
            )}
          </div>
          {matches.isLoading ? (
            <Loading />
          ) : (matches.data?.matches.length ?? 0) === 0 ? (
            <Empty>
              No close match yet. Fill in your profile's "about", problem and solution for better suggestions, or look
              through all the mentors below.
            </Empty>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {matches.data!.matches.map((m) => (
                <MentorCard
                  key={m.mentorId}
                  mentor={m.mentor}
                  reason={m.reason}
                  state={stateOf(m.mentorId)}
                  onRequest={canRequest ? () => setTarget(m.mentor) : undefined}
                />
              ))}
            </div>
          )}
          <div>
            <Button variant="outline" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Hide" : "See all mentors"}
            </Button>
          </div>
          {showAll &&
            (all.isLoading ? (
              <Loading />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {(all.data?.mentors ?? []).map((mentor) => (
                  <MentorCard
                    key={mentor.id}
                    mentor={mentor}
                    state={stateOf(mentor.id)}
                    onRequest={canRequest ? () => setTarget(mentor) : undefined}
                  />
                ))}
              </div>
            ))}
        </section>
      )}

      {past.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Earlier</h2>
          {past.map((m) => (
            <p key={m.id} className="text-sm text-muted-foreground">
              {m.mentor.name}:{" "}
              <span className={cn(m.state === "declined" && "text-rose-600")}>
                {MENTORSHIP_STATE_LABELS[m.state].toLowerCase()}
              </span>
              {m.responseNote ? ` (“${m.responseNote}”)` : ""}
            </p>
          ))}
        </section>
      )}

      <Dialog open={Boolean(target)} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ask {target?.name} to mentor you</DialogTitle>
            <DialogDescription>
              They get your message by email with your startup's details, and answer from their account.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={5}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Introduce your startup and say why you'd like their guidance…"
          />
          {request.isError && <p className="text-sm text-destructive">{errorMessage(request.error)}</p>}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setTarget(null)}>
              Cancel
            </Button>
            <Button onClick={() => request.mutate()} disabled={request.isPending || note.trim().length < 20}>
              {request.isPending ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />} Send request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
