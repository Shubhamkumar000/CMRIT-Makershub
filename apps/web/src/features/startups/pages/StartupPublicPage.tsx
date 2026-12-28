import { STARTUP_STATUS_LABELS } from "@makershub/shared";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  ExternalLink,
  Globe,
  GraduationCap,
  Layers,
  Loader2,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import { useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Navbar from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { startupsAPI } from "../api";
import { FounderLine } from "../feed/FeedCard";
import { MediaCarousel } from "../feed/MediaCarousel";
import { StartupCover } from "../feed/StartupCover";
import { useConnect } from "../feed/useConnect";
import { useBack } from "@/hooks/useBack";

const monthLabel = (value: string) =>
  value ? new Date(`${value}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : "";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-6 shadow-sm">
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="mt-2 whitespace-pre-wrap leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

// A startup's public page (/startups/:slug), opened from "Take a look" on the feed.
export default function StartupPublicPage() {
  const { slug = "" } = useParams();
  const goBack = useBack("/startups");
  const [params, setParams] = useSearchParams();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["public-startup", slug],
    queryFn: () => startupsAPI.publicStartup(slug),
    retry: false,
  });
  const connect = useConnect((target) => `/startups/${target.slug}?connect=1`);
  const startup = data?.startup;

  useEffect(() => {
    if (startup && params.get("connect") === "1") {
      connect.open({ slug: startup.slug, name: startup.name });
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startup]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-primary" size={32} />
      </div>
    );
  }
  if (isError || !startup) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="flex flex-col items-center gap-3 px-6 pt-40 text-center">
          <h1 className="text-2xl font-bold">Startup not found</h1>
          <p className="text-muted-foreground">It may have been taken off the feed.</p>
          <Button asChild>
            <Link to="/startups/feed">Browse startups</Link>
          </Button>
        </div>
      </div>
    );
  }

  const details: { icon: typeof Globe; label: string; value: React.ReactNode }[] = [
    ...(startup.foundedOn ? [{ icon: CalendarDays, label: "Founded", value: monthLabel(startup.foundedOn) }] : []),
    { icon: Layers, label: "Stage", value: startup.stage },
    ...(startup.sector ? [{ icon: Sparkles, label: "Sector", value: startup.sector }] : []),
    { icon: GraduationCap, label: "At CMRIT since", value: formatDate(startup.incubatedAt) },
    ...(startup.website
      ? [
          {
            icon: Globe,
            label: "Website",
            value: (
              <a
                href={startup.website}
                target="_blank"
                rel="noreferrer"
                className="break-all font-medium text-primary hover:underline"
              >
                {startup.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
              </a>
            ),
          },
        ]
      : []),
  ];

  const identity = (
    <div className="rounded-2xl border bg-card p-6 shadow-sm">
      <div className="flex items-center gap-3">
        {startup.logo ? (
          <img src={imageUrl(startup.logo, 160)} alt="" className="h-14 w-14 rounded-2xl border object-cover" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-2xl font-extrabold text-primary">
            {startup.name.slice(0, 1)}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight">{startup.name}</h1>
          {startup.status === "graduated" && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
              {STARTUP_STATUS_LABELS.graduated}
            </span>
          )}
        </div>
      </div>
      {startup.tagline && <p className="mt-3 text-muted-foreground">{startup.tagline}</p>}
      <div className="mt-4 space-y-2">
        {startup.founders.map((founder) => (
          <FounderLine key={founder.name} founders={[founder]} />
        ))}
      </div>
      <Button
        className="mt-5 w-full"
        size="lg"
        onClick={() => connect.open({ slug: startup.slug, name: startup.name })}
      >
        <MessageCircle size={18} /> Say something to the founder
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-muted/30">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-24 sm:px-6 lg:pt-28">
        <button
          onClick={goBack}
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={16} /> Back
        </button>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
          <div className="space-y-6">
            <MediaCarousel
              media={startup.media}
              label={`${startup.name} photos and videos`}
              fallback={
                <StartupCover
                  name={startup.name}
                  tagline={startup.tagline}
                  logo={startup.logo}
                  sector={startup.sector}
                />
              }
              rounded
              className="aspect-[4/5] w-full shadow-xl sm:aspect-video"
            />
            {/* On phones the name and "Say something" come right after the photos. */}
            <div className="lg:hidden">{identity}</div>
            {startup.about && <Section title={`About ${startup.name}`}>{startup.about}</Section>}
            {startup.problem && <Section title="The problem">{startup.problem}</Section>}
            {startup.solution && <Section title="What they're building">{startup.solution}</Section>}
            {startup.extraSections.map((section) => (
              <Section key={section.heading} title={section.heading}>
                {section.body}
              </Section>
            ))}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="hidden lg:block">{identity}</div>

            <div className="rounded-2xl border bg-card p-6 shadow-sm">
              <dl className="space-y-3.5 text-sm">
                {details.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex gap-3">
                    <Icon size={17} className="mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="font-medium">{value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
              {startup.links.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
                  {startup.links.map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold hover:bg-muted"
                    >
                      {link.label} <ExternalLink size={12} />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {startup.mentors.length > 0 && (
              <div className="rounded-2xl border bg-card p-6 shadow-sm">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Mentored by</h2>
                <ul className="mt-3 space-y-3">
                  {startup.mentors.map((mentor) => (
                    <li key={mentor.name} className="flex items-center gap-3">
                      {mentor.photo ? (
                        <img src={imageUrl(mentor.photo, 96)} alt="" className="h-10 w-10 rounded-full object-cover" />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-100 font-bold text-violet-700">
                          {mentor.name.replace(/^(Dr\.|Prof\.)\s*/i, "").slice(0, 1)}
                        </div>
                      )}
                      <div className="min-w-0 text-sm">
                        <p className="font-semibold">{mentor.name}</p>
                        <p className="truncate text-muted-foreground">
                          {mentor.designation}
                          {mentor.department ? `, ${mentor.department}` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
      </main>
      {connect.dialog}
    </div>
  );
}
