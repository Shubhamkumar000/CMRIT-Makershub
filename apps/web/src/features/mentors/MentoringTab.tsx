import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, GraduationCap, Loader2, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, formatDate, timeAgo } from "@/lib/format";
import { mentorsAPI, type MyMentoring } from "./api";

type Mentorship = MyMentoring["mentorships"][number];

function RequestCard({ mentorship }: { mentorship: Mentorship }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const respond = useMutation({
    mutationFn: (accept: boolean) => mentorsAPI.respond(mentorship.id, accept, note),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["mentoring"] }),
  });
  const d = mentorship.details;
  return (
    <article className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-600">Mentor request</p>
            <h3 className="text-lg font-bold">{mentorship.startup.name}</h3>
            {d?.tagline && <p className="text-sm text-muted-foreground">{d.tagline}</p>}
          </div>
          <span className="text-xs text-muted-foreground">{timeAgo(mentorship.createdAt)}</span>
        </div>
        <blockquote className="rounded-xl bg-violet-50 p-3 text-sm italic text-violet-950 dark:bg-violet-950/40 dark:text-violet-100">
          “{mentorship.note}” — {mentorship.requestedBy}
        </blockquote>
        {d && (
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            {d.about && (
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-muted-foreground">About</dt>
                <dd className="whitespace-pre-wrap">{d.about}</dd>
              </div>
            )}
            {d.problem && (
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">Problem</dt>
                <dd className="line-clamp-4 whitespace-pre-wrap">{d.problem}</dd>
              </div>
            )}
            {d.solution && (
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">Solution</dt>
                <dd className="line-clamp-4 whitespace-pre-wrap">{d.solution}</dd>
              </div>
            )}
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">Founder</dt>
              <dd>{d.founderName}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">Stage</dt>
              <dd>{d.stage}</dd>
            </div>
          </dl>
        )}
        <Textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="A note for the team (optional)"
        />
        {respond.isError && <p className="text-sm text-destructive">{errorMessage(respond.error)}</p>}
      </div>
      <footer className="flex gap-2 border-t bg-muted/30 px-5 py-3">
        <Button onClick={() => respond.mutate(true)} disabled={respond.isPending}>
          {respond.isPending ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />} Accept
        </Button>
        <Button variant="ghost" onClick={() => respond.mutate(false)} disabled={respond.isPending}>
          <X size={16} /> Decline
        </Button>
      </footer>
    </article>
  );
}

// The mentor's side, in their own dashboard: requests from startups and the startups they mentor.
export function MentoringTab() {
  const { data, isLoading, isError, error } = useQuery({ queryKey: ["mentoring"], queryFn: mentorsAPI.me });
  if (isLoading) return <Loader2 className="mx-auto mt-10 animate-spin text-primary" />;
  if (isError) return <p className="text-destructive">{errorMessage(error)}</p>;
  if (!data?.mentor) {
    return (
      <div className="rounded-2xl border border-dashed bg-card p-10 text-center">
        <GraduationCap className="mx-auto text-violet-500" size={36} />
        <p className="mt-3 font-semibold">You're not listed as a mentor</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          Faculty who would like to mentor startups can ask the incubation centre to add them. Requests are matched by
          your email address.
        </p>
      </div>
    );
  }
  const requests = data.mentorships.filter((m) => m.state === "requested");
  const active = data.mentorships.filter((m) => m.state === "accepted");
  const past = data.mentorships.filter((m) => m.state === "ended");
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Requests ({requests.length})
        </h2>
        {requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No requests waiting.</p>
        ) : (
          requests.map((m) => <RequestCard key={m.id} mentorship={m} />)
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Startups you mentor ({active.length}/{data.mentor.capacity})
        </h2>
        {active.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet.</p>
        ) : (
          active.map((m) => (
            <Link
              key={m.id}
              to={`/startup/${m.startup.slug}`}
              className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-sm transition hover:shadow-md"
            >
              <div className="min-w-0">
                <p className="font-bold">{m.startup.name}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {m.startup.tagline || m.details?.tagline} · since {formatDate(m.respondedAt ?? m.createdAt)}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">
                Open dashboard <ArrowRight size={15} />
              </span>
            </Link>
          ))
        )}
      </section>
      {past.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Earlier</h2>
          {past.map((m) => (
            <p key={m.id} className="text-sm text-muted-foreground">
              {m.startup.name} (ended {m.endedAt ? formatDate(m.endedAt) : ""})
            </p>
          ))}
        </section>
      )}
    </div>
  );
}
