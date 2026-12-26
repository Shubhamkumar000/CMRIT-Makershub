import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { useRef } from "react";
import { Link } from "react-router-dom";
import { imageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import { eventsAPI } from "../api";
import { eventDay, eventWhen, phaseBadge } from "../time";

// The home page's events: published events, soonest first, then those that have ended (until the admin archives
// them). Each card opens the event's page.
export default function EventsSection() {
  const { data, isLoading } = useQuery({ queryKey: ["events", "public"], queryFn: eventsAPI.list });
  const track = useRef<HTMLDivElement>(null);
  const events = data?.events ?? [];
  const scroll = (dir: number) =>
    track.current?.scrollBy({ left: dir * (track.current.clientWidth * 0.8), behavior: "smooth" });

  return (
    <section id="events" className="relative py-20">
      <div className="mx-auto w-full max-w-[1500px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-primary">Events & hackathons</p>
            <h2 className="mt-1 text-3xl font-bold text-foreground md:text-4xl">What's happening</h2>
          </div>
          {events.length > 3 && (
            <div className="flex gap-2">
              <button
                onClick={() => scroll(-1)}
                className="rounded-full border bg-card p-2.5 shadow-sm hover:bg-muted"
                aria-label="Previous events"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                onClick={() => scroll(1)}
                className="rounded-full border bg-card p-2.5 shadow-sm hover:bg-muted"
                aria-label="More events"
              >
                <ChevronRight size={20} />
              </button>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[420px] animate-pulse rounded-3xl bg-card/70" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed bg-card/70 px-6 py-14 text-center text-muted-foreground backdrop-blur">
            New events and hackathons will appear here soon.
          </div>
        ) : (
          <div
            ref={track}
            className="mt-8 flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {events.map((event) => {
              const badge = phaseBadge(event);
              const { day, month } = eventDay(event.startsAt);
              return (
                <Link
                  key={event.id}
                  to={`/events/${event.slug}`}
                  className="group flex w-[85%] shrink-0 snap-start flex-col overflow-hidden rounded-3xl border bg-card shadow-lg transition hover:-translate-y-1 hover:shadow-2xl sm:w-[calc(50%-10px)] lg:w-[calc(33.333%-14px)]"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-primary to-[#0b3b4a]">
                    {event.posterUrl ? (
                      <img
                        src={imageUrl(event.posterUrl, 800)}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center p-6 text-center text-2xl font-extrabold text-white/90">
                        {event.title}
                      </div>
                    )}
                    <span
                      className={cn(
                        "absolute left-4 top-4 rounded-full px-3 py-1 text-xs font-bold shadow",
                        badge.className,
                      )}
                    >
                      {badge.label}
                    </span>
                    <div className="absolute right-4 top-4 flex h-14 w-14 flex-col items-center justify-center rounded-2xl bg-white/95 text-slate-900 shadow">
                      <span className="text-xl font-extrabold leading-none">{day}</span>
                      <span className="text-[11px] font-bold uppercase">{month}</span>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-primary">{event.type}</p>
                    <h3 className="mt-1 line-clamp-2 text-xl font-bold">{event.title}</h3>
                    <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{event.summary}</p>
                    <div className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                      <p className="flex items-center gap-2">
                        <CalendarDays size={15} className="shrink-0" /> {eventWhen(event)}
                      </p>
                      {event.venue && (
                        <p className="flex items-center gap-2 truncate">
                          <MapPin size={15} className="shrink-0" /> {event.venue}
                        </p>
                      )}
                    </div>
                    <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-semibold text-primary">
                      See details <ArrowRight size={16} className="transition group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
