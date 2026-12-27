import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { SectionHeading, Stagger, StaggerItem } from "@/components/motion";
import { Panel } from "@/components/layout/Panel";
import { photos } from "@/lib/photos";

const offers = [
  {
    photo: photos.startupTeam,
    title: "Incubation",
    text: "Apply with a startup or an idea. Selected teams are incubated and get their own founder dashboard.",
    to: "/apply",
    cta: "Apply now",
  },
  {
    photo: photos.campusLab,
    title: "Makerspace & labs",
    text: "3D printers, laser cutting, CNC, electronics benches and rooms, booked by the hour.",
    to: "/book",
    cta: "Book a slot",
  },
  {
    photo: photos.mentoring,
    title: "Faculty mentors",
    text: "Incubated founders are matched with CMRIT faculty mentors for regular meetings and reviews.",
    to: "/startups",
    cta: "Meet our startups",
  },
  {
    photo: photos.factory,
    title: "MSME support",
    text: "As an MSME Host Institute, we help businesses connect, onboard and use the centre's resources.",
    to: "/msme-hi",
    cta: "Connect your business",
  },
  {
    photo: photos.campusSeminar,
    title: "Events & hackathons",
    text: "Workshops, talks, competitions and hackathons that bring builders together.",
    to: "/#events",
    cta: "See what's on",
  },
  {
    photo: photos.resources,
    title: "Resources",
    text: "Guides, templates and know-how for founders, from first prototype to funding.",
    to: "/resources",
    cta: "Browse resources",
  },
];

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
          {offers.map(({ photo, title, text, to, cta }) => (
            <StaggerItem key={title}>
              <Link
                to={to}
                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift"
              >
                <div className="h-36 overflow-hidden bg-slate-100">
                  <img
                    src={photo}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="text-lg font-bold text-ink">{title}</h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-700">{text}</p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-primary">
                    {cta}
                    <ArrowUpRight
                      size={16}
                      className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    />
                  </span>
                </div>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </Panel>
  );
}
