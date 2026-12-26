import { feedReadinessProblems } from "@makershub/shared";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Globe2,
  GraduationCap,
  PencilLine,
  Target,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { meetingsAPI } from "@/features/meetings/api";
import { MeetingCard } from "@/features/meetings/components/MeetingCard";
import { mentorsAPI } from "@/features/mentors/api";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../../api";
import { can, useStartup } from "../context";
import { Panel } from "./common";

const daysSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));

export function OverviewSection() {
  const { startup, ref, sectionLink, role } = useStartup();
  const rights = can(role);
  const meetings = useQuery({ queryKey: ["meetings", "startup", ref], queryFn: () => meetingsAPI.forStartup(ref) });
  const team = useQuery({ queryKey: ["team", ref], queryFn: () => startupsAPI.team(ref) });
  const milestones = useQuery({ queryKey: ["milestones", ref], queryFn: () => startupsAPI.milestones(ref) });
  const mentorships = useQuery({ queryKey: ["mentorships", ref], queryFn: () => mentorsAPI.mentorships(ref) });

  const next = (meetings.data?.meetings ?? [])
    .filter(
      (m) => m.status === "scheduled" && new Date(m.scheduledAt).getTime() + m.durationMinutes * 60_000 > Date.now(),
    )
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0];
  const done = (milestones.data?.milestones ?? []).filter((m) => m.status === "done").length;
  const totalMilestones = milestones.data?.milestones.length ?? 0;
  const mentorNames = (mentorships.data?.mentorships ?? [])
    .filter((m) => m.state === "accepted")
    .map((m) => m.mentor.name);
  const feedProblems = feedReadinessProblems(startup.profile);

  // Getting started: the first things a newly incubated team should do.
  const steps = [
    { done: (team.data?.members.length ?? 1) > 1, label: "Invite your team", to: "team", show: rights.manageTeam },
    { done: mentorNames.length > 0, label: "Find a mentor", to: "mentors", show: rights.requestMentors },
    { done: !startup.weeklyUpdateDue, label: "Post this week's update", to: "progress", show: rights.writeUpdates },
    { done: startup.feed.status === "live", label: "Get on the startup feed", to: "feed", show: rights.editProfile },
  ].filter((s) => s.show);

  const stats = [
    { icon: CalendarClock, label: "at CMRIT", value: `Day ${daysSince(startup.incubatedAt) + 1}` },
    { icon: Users, label: "Team", value: team.data?.members.length ?? "–" },
    { icon: GraduationCap, label: "Mentors", value: startup.mentorCount },
    { icon: Target, label: "Milestones done", value: totalMilestones ? `${done}/${totalMilestones}` : "–" },
  ];

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-cyan-600 to-[#0b3b4a] p-6 text-white shadow-lg sm:p-8">
        <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <p className="text-sm font-semibold uppercase tracking-wider text-white/75">
          {role === "mentor" ? "You are mentoring" : role === "admin" ? "Startup" : "Welcome back"}
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{startup.name}</h1>
        {startup.tagline && <p className="mt-1 max-w-2xl text-white/85">{startup.tagline}</p>}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map(({ icon: Icon, label, value }) => (
            <div key={label} className="rounded-2xl bg-white/10 p-3 backdrop-blur-sm">
              <Icon size={16} className="text-white/75" />
              <p className="mt-1.5 text-2xl font-extrabold">{value}</p>
              <p className="text-xs text-white/75">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {rights.writeUpdates && startup.weeklyUpdateDue && (
        <Link
          to={sectionLink("progress")}
          className={cn(
            "flex items-center justify-between gap-3 rounded-2xl border p-4 transition hover:shadow-md",
            startup.weeklyUpdateOverdue
              ? "border-rose-200 bg-rose-50 dark:bg-rose-950/30"
              : "border-amber-200 bg-amber-50 dark:bg-amber-950/30",
          )}
        >
          <span className="flex items-center gap-3">
            <PencilLine className={startup.weeklyUpdateOverdue ? "text-rose-600" : "text-amber-600"} />
            <span>
              <span className="block font-semibold">
                {startup.weeklyUpdateOverdue ? "Your weekly update is overdue" : "This week's update is due"}
              </span>
              <span className="text-sm text-muted-foreground">
                Two minutes: what you did, what's next, what's blocking you.
              </span>
            </span>
          </span>
          <ArrowRight className="shrink-0" />
        </Link>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Panel>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold">Next meeting</h2>
              <Link to={sectionLink("meetings")} className="text-sm font-semibold text-primary hover:underline">
                All meetings
              </Link>
            </div>
            {next ? (
              <MeetingCard meeting={next} />
            ) : (
              <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
            )}
          </Panel>

          <Panel>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold">Milestones</h2>
              <Link to={sectionLink("progress")} className="text-sm font-semibold text-primary hover:underline">
                Progress
              </Link>
            </div>
            {totalMilestones === 0 ? (
              <p className="text-sm text-muted-foreground">No milestones yet.</p>
            ) : (
              <>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${(done / totalMilestones) * 100}%` }}
                  />
                </div>
                <ul className="mt-4 space-y-2">
                  {milestones.data!.milestones.slice(0, 5).map((m) => (
                    <li key={m.id} className="flex items-center gap-2.5 text-sm">
                      {m.status === "done" ? (
                        <CheckCircle2 size={17} className="shrink-0 text-emerald-500" />
                      ) : (
                        <Circle
                          size={17}
                          className={cn(
                            "shrink-0",
                            m.status === "in_progress" ? "text-amber-500" : "text-muted-foreground",
                          )}
                        />
                      )}
                      <span className={cn("truncate", m.status === "done" && "text-muted-foreground line-through")}>
                        {m.title}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          {role !== "admin" && steps.some((s) => !s.done) && (
            <Panel>
              <h2 className="font-bold">Getting started</h2>
              <ul className="mt-3 space-y-1">
                {steps.map((step) => (
                  <li key={step.label}>
                    <Link
                      to={sectionLink(step.to)}
                      className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-muted"
                    >
                      {step.done ? (
                        <CheckCircle2 size={18} className="text-emerald-500" />
                      ) : (
                        <Circle size={18} className="text-muted-foreground" />
                      )}
                      <span className={cn(step.done && "text-muted-foreground line-through")}>{step.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel>
            <h2 className="flex items-center gap-2 font-bold">
              <GraduationCap size={17} /> Mentors
            </h2>
            {mentorNames.length > 0 ? (
              <ul className="mt-2 space-y-1 text-sm">
                {mentorNames.map((name) => (
                  <li key={name} className="font-medium">
                    {name}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No mentor yet.{" "}
                {rights.requestMentors && (
                  <Link to={sectionLink("mentors")} className="font-semibold text-primary hover:underline">
                    See suggestions
                  </Link>
                )}
              </p>
            )}
          </Panel>
          {role !== "mentor" && (
            <Panel>
              <h2 className="flex items-center gap-2 font-bold">
                <Globe2 size={17} /> On the startup feed
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {startup.feed.status === "live"
                  ? startup.feed.adminHidden || startup.feed.founderHidden
                    ? "Approved, but hidden right now."
                    : "Live: anyone can see your startup from the home page."
                  : startup.feed.status === "pending"
                    ? "Waiting for the incubation centre's approval."
                    : startup.feed.status === "rejected"
                      ? "The incubation centre asked for changes."
                      : feedProblems.length > 0
                        ? `${feedProblems.length} thing${feedProblems.length > 1 ? "s" : ""} to add before you can send it for approval.`
                        : "Ready to send for approval."}
              </p>
              <Link
                to={sectionLink("feed")}
                className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
              >
                Open <ArrowRight size={14} />
              </Link>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
