import { EVENT_MODE_LABELS, isRegistrationOpen } from "@makershub/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, ExternalLink, Loader2, MapPin, Phone, Trophy, Users, UserCheck } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { RichText } from "@/components/common/RichText";
import Footer from "@/components/layout/Footer";
import Navbar from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MediaCarousel } from "@/features/startups/feed/MediaCarousel";
import { eventsAPI } from "../api";
import { eventWhen, phaseBadge } from "../time";
import { useBack } from "@/hooks/useBack";

// An event's page (/events/:slug): everything about it, and the registration form link. Open to everyone.
export default function EventPage() {
  const { slug = "" } = useParams();
  const goBack = useBack("/#events");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["event", slug],
    queryFn: () => eventsAPI.get(slug),
    retry: false,
  });
  const event = data?.event;

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-primary" size={32} />
      </div>
    );
  }
  if (isError || !event) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="flex flex-col items-center gap-3 px-6 pt-40 text-center">
          <h1 className="text-2xl font-bold">Event not found</h1>
          <Button asChild>
            <Link to="/#events">See all events</Link>
          </Button>
        </div>
      </div>
    );
  }

  const badge = phaseBadge(event);
  const open = isRegistrationOpen(event);
  const pictures = [event.posterUrl, ...event.photos]
    .filter(Boolean)
    .map((url) => ({ kind: "image" as const, url, posterUrl: "", duration: null }));
  const facts = [
    { icon: CalendarDays, label: "When", value: eventWhen(event) },
    {
      icon: MapPin,
      label: EVENT_MODE_LABELS[event.mode],
      value: event.venue || (event.mode === "online" ? "Online" : "To be announced"),
    },
    ...(event.teamSize ? [{ icon: Users, label: "Team size", value: event.teamSize }] : []),
    ...(event.eligibility ? [{ icon: UserCheck, label: "Who can take part", value: event.eligibility }] : []),
    ...(event.contactName || event.contactInfo
      ? [{ icon: Phone, label: "Contact", value: [event.contactName, event.contactInfo].filter(Boolean).join(" · ") }]
      : []),
  ];

  const registerBox = (
    <div className="rounded-2xl border bg-card p-6 shadow-sm">
      <span className={cn("inline-block rounded-full px-3 py-1 text-xs font-bold", badge.className)}>
        {badge.label}
      </span>
      <h1 className="mt-3 text-2xl font-extrabold tracking-tight">{event.title}</h1>
      <p className="mt-1 text-sm font-semibold uppercase tracking-wider text-primary">{event.type}</p>
      <p className="mt-3 text-muted-foreground">{event.summary}</p>
      {event.registrationUrl ? (
        open ? (
          <>
            <Button asChild size="lg" className="mt-5 w-full">
              <a href={event.registrationUrl} target="_blank" rel="noreferrer">
                Register now <ExternalLink size={16} />
              </a>
            </Button>
            {event.registrationDeadline && (
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Registration closes {formatDateTime(event.registrationDeadline)}
              </p>
            )}
          </>
        ) : (
          <p className="mt-5 rounded-xl bg-muted px-4 py-3 text-center text-sm font-semibold text-muted-foreground">
            Registration closed
          </p>
        )
      ) : null}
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
            {pictures.length > 0 ? (
              <MediaCarousel
                media={pictures}
                label={`${event.title} poster and photos`}
                rounded
                className="aspect-[4/3] w-full shadow-xl sm:aspect-video"
              />
            ) : (
              // No poster yet: the same branded block the event card uses.
              <div className="relative flex aspect-[4/3] w-full flex-col justify-end overflow-hidden rounded-2xl bg-gradient-to-br from-[#0e7490] via-[#0b4a5e] to-ink p-6 text-white shadow-lift sm:aspect-video sm:p-10">
                <div className="bg-grid absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_75%)]" />
                <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 animate-float-slow rounded-full bg-cyan-400/30 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-20 left-10 h-60 w-60 animate-float-slower rounded-full bg-lime-400/15 blur-3xl" />
                <p className="relative text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">{event.type}</p>
                <p className="relative mt-2 max-w-2xl font-display text-3xl font-extrabold leading-tight sm:text-5xl">
                  {event.title}
                </p>
                {event.summary && <p className="relative mt-3 max-w-xl text-white/75">{event.summary}</p>}
              </div>
            )}
            <div className="lg:hidden">{registerBox}</div>
            {event.results && (
              <section className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 to-card p-6 shadow-sm dark:from-amber-950/30">
                <h2 className="flex items-center gap-2 text-lg font-bold text-amber-800 dark:text-amber-200">
                  <Trophy size={20} /> Results
                </h2>
                <RichText text={event.results} className="mt-2" />
              </section>
            )}
            {event.description && (
              <section className="rounded-2xl border bg-card p-6 shadow-sm">
                <h2 className="text-lg font-bold">About the event</h2>
                <RichText text={event.description} className="mt-2" />
              </section>
            )}
            {event.prizes && (
              <section className="rounded-2xl border bg-card p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <Trophy size={18} className="text-amber-500" /> Prizes
                </h2>
                <RichText text={event.prizes} className="mt-2" />
              </section>
            )}
          </div>
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="hidden lg:block">{registerBox}</div>
            <div className="rounded-2xl border bg-card p-6 shadow-sm">
              <dl className="space-y-3.5 text-sm">
                {facts.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex gap-3">
                    <Icon size={17} className="mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="font-medium">{value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </div>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  );
}
