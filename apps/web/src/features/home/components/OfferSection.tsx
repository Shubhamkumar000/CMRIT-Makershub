import { ArrowUpRight, CalendarClock, Handshake, Lightbulb, LibraryBig, PartyPopper, UsersRound } from "lucide-react";
import type { MouseEvent } from "react";
import { Link } from "react-router-dom";
import { SectionHeading, Stagger, StaggerItem } from "@/components/motion";
import { Panel } from "@/components/layout/Panel";

const offers = [
  {
    icon: Lightbulb,
    title: "Incubation",
    text: "Apply with a startup or an idea. Selected teams are incubated and get their own founder dashboard.",
    to: "/apply",
    cta: "Apply now",
  },
  {
    icon: CalendarClock,
    title: "Makerspace & labs",
    text: "3D printers, laser cutting, CNC, electronics benches and rooms, booked by the hour.",
    to: "/book",
    cta: "Book a slot",
  },
  {
    icon: UsersRound,
    title: "Faculty mentors",
    text: "Incubated founders are matched with CMRIT faculty mentors for regular meetings and reviews.",
    to: "/startups",
    cta: "Meet our startups",
  },
  {
    icon: Handshake,
    title: "MSME support",
    text: "As an MSME Host Institute, we help businesses connect, onboard and use the centre's resources.",
    to: "/msme-hi",
    cta: "Connect your business",
  },
  {
    icon: PartyPopper,
    title: "Events & hackathons",
    text: "Workshops, talks, competitions and hackathons that bring builders together.",
    to: "/#events",
    cta: "See what's on",
  },
  {
    icon: LibraryBig,
    title: "Resources",
    text: "Guides, templates and know-how for founders, from first prototype to funding.",
    to: "/resources",
    cta: "Browse resources",
  },
];

// A soft light follows the pointer across each card.
const trackPointer = (event: MouseEvent<HTMLElement>) => {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--x", `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty("--y", `${event.clientY - rect.top}px`);
};

export default function OfferSection() {
  return (
    <Panel id="services" compact>
      <div>
        <SectionHeading
          align="center"
          eyebrow="What we offer"
          title="Everything a young venture needs, under one roof"
          description="From the first sketch to a registered company: space, machines, mentors and a community that has done it before."
        />
        <Stagger className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offers.map(({ icon: Icon, title, text, to, cta }) => (
            <StaggerItem key={title}>
              <Link
                to={to}
                onMouseMove={trackPointer}
                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift"
              >
                <span className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 [background:radial-gradient(420px_circle_at_var(--x)_var(--y),hsl(var(--primary)/0.10),transparent_45%)] group-hover:opacity-100" />
                <div className="relative flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15 transition-all duration-300 group-hover:bg-primary group-hover:text-white group-hover:scale-105">
                    <Icon size={19} />
                  </span>
                  <h3 className="text-lg font-bold text-ink">{title}</h3>
                </div>
                <p className="relative mt-3 flex-1 text-sm leading-relaxed text-slate-600">{text}</p>
                <span className="relative mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-primary">
                  {cta}
                  <ArrowUpRight
                    size={16}
                    className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </span>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </Panel>
  );
}
