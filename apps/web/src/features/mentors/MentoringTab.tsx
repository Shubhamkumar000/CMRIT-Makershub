import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, CheckCircle2, GraduationCap, Inbox, Loader2, Rocket, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, formatDate, timeAgo } from "@/lib/format";
import { imageUrl } from "@/lib/media";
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
    <article className="overflow-hidden rounded-2xl border border-slate-200/80 bg-card shadow-soft">
      <div className="space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Mentor request</p>
            <h3 className="text-lg font-bold">{mentorship.startup.name}</h3>
            {d?.tagline && <p className="text-sm text-muted-foreground">{d.tagline}</p>}
          </div>
          <span className="text-xs text-muted-foreground">{timeAgo(mentorship.createdAt)}</span>
        </div>
        <blockquote className="rounded-xl border-l-4 border-primary/40 bg-accent p-3 text-sm italic text-ink">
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

function StartupBadge({ name, logo }: { name: string; logo: string }) {
  return logo ? (
    <img src={imageUrl(logo, 120)} alt="" className="h-12 w-12 shrink-0 rounded-xl border bg-white object-cover" />
  ) : (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary font-display text-lg font-extrabold text-white">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function SectionTitle({ children, count }: { children: string; count?: string }) {
  return (
    <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
      {count && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-foreground">{count}</span>}
    </h2>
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
        <GraduationCap className="mx-auto text-primary" size={36} />
        <p className="mt-3 font-semibold">You're not listed as a mentor</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          Faculty who would like to mentor startups can ask the incubation centre to add them. Requests are matched by
          your email address.
        </p>
      </div>
    );
  }
  const mentor = data.mentor;
  const requests = data.mentorships.filter((m) => m.state === "requested");
  const active = data.mentorships.filter((m) => m.state === "accepted");
  const past = data.mentorships.filter((m) => m.state === "ended");
  const used = Math.min(100, Math.round((active.length / Math.max(1, mentor.capacity)) * 100));

  return (
    <div className="space-y-8">
      {/* At a glance */}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-primary p-5 text-white shadow-md sm:col-span-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/80">Startups you mentor</p>
          <p className="mt-1 font-display text-3xl font-extrabold">
            {active.length}
            <span className="text-lg font-semibold text-white/70"> / {mentor.capacity}</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/25" aria-hidden>
            <div className="h-full rounded-full bg-white" style={{ width: `${used}%` }} />
          </div>
          <p className="mt-2 text-xs text-white/80">
            {active.length >= mentor.capacity
              ? "You're at your limit"
              : `Room for ${mentor.capacity - active.length} more`}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-card p-5 shadow-soft">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Inbox size={14} /> Requests waiting
          </p>
          <p className="mt-1 font-display text-3xl font-extrabold text-ink">{requests.length}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {requests.length ? "Reply below; the team is notified in the app." : "Nothing to answer right now."}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-card p-5 shadow-soft">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Sparkles size={14} /> Your expertise
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {mentor.expertise.length ? (
              mentor.expertise.map((e) => (
                <span
                  key={e}
                  className="rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground"
                >
                  {e}
                </span>
              ))
            ) : (
              <span className="text-sm text-muted-foreground">Not set yet</span>
            )}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Founders are matched to you on these.</p>
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle count={String(requests.length)}>Requests</SectionTitle>
        {requests.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-dashed bg-card px-5 py-4 text-sm text-muted-foreground">
            <CheckCircle2 size={18} className="text-emerald-600" /> No requests waiting.
          </div>
        ) : (
          requests.map((m) => <RequestCard key={m.id} mentorship={m} />)
        )}
      </section>

      <section className="space-y-3">
        <SectionTitle count={`${active.length}/${mentor.capacity}`}>Startups you mentor</SectionTitle>
        {active.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-card px-5 py-8 text-center text-sm text-muted-foreground">
            <Rocket className="mx-auto mb-2 text-primary/60" size={28} />
            When you accept a request, the startup appears here with a link to its dashboard.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {active.map((m) => (
              <Link
                key={m.id}
                to={`/startup/${m.startup.slug}`}
                className="group flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-card p-5 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lift"
              >
                <div className="flex items-center gap-3">
                  <StartupBadge name={m.startup.name} logo={m.startup.logo} />
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-bold text-ink">{m.startup.name}</p>
                    <p className="line-clamp-1 text-sm text-muted-foreground">
                      {m.startup.tagline || m.details?.tagline}
                    </p>
                  </div>
                </div>
                <dl className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Founder</dt>
                    <dd className="truncate font-semibold text-ink">{m.details?.founderName || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Stage</dt>
                    <dd className="truncate font-semibold text-ink">{m.details?.stage || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Mentoring since</dt>
                    <dd className="truncate font-semibold text-ink">{formatDate(m.respondedAt ?? m.createdAt)}</dd>
                  </div>
                </dl>
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  Open dashboard <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-2">
          <SectionTitle>Earlier</SectionTitle>
          <ul className="divide-y rounded-2xl border bg-card">
            {past.map((m) => (
              <li key={m.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="font-medium">{m.startup.name}</span>
                <span className="text-muted-foreground">ended {m.endedAt ? formatDate(m.endedAt) : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
