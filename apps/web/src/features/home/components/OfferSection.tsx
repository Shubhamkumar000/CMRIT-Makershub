import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Stagger, StaggerItem } from "@/components/motion";
import { Panel } from "@/components/layout/Panel";
import {
  BookOpenLightbulbColor,
  BuildingStoreColor,
  LightbulbFilamentColor,
  PeopleChatColor,
  TrophyColor,
  WrenchScrewdriverColor,
} from "@fluentui/react-icons";

const offers = [
  {
    icon: LightbulbFilamentColor,
    title: "Incubation",
    text: "Apply with a startup or an idea and get incubated at CMRIT.",
    to: "/apply",
    cta: "Apply now",
  },
  {
    icon: WrenchScrewdriverColor,
    title: "Makerspace & labs",
    text: "3D printers, laser cutting, CNC, electronics and rooms, by the hour.",
    to: "/book",
    cta: "Book a slot",
  },
  {
    icon: PeopleChatColor,
    title: "Faculty mentors",
    text: "Incubated founders are matched with CMRIT faculty mentors.",
    to: "/startups",
    cta: "Meet our startups",
  },
  {
    icon: BuildingStoreColor,
    title: "MSME support",
    text: "We help businesses connect with and use the centre's resources.",
    to: "/msme-hi",
    cta: "Connect your business",
  },
  {
    icon: TrophyColor,
    title: "Events & hackathons",
    text: "Workshops, talks, competitions and hackathons that bring builders together.",
    to: "/#events",
    cta: "See what's on",
  },
  {
    icon: BookOpenLightbulbColor,
    title: "Resources",
    text: "Guides, templates and know-how for founders, from first prototype to funding.",
    to: "/resources",
    cta: "Browse resources",
  },
];

export default function OfferSection() {
  return (
    <Panel id="services" compact>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">What we offer</p>
          <h2 className="mt-2 text-2xl font-extrabold text-ink sm:text-3xl">
            Everything a young venture needs, under one roof
          </h2>
        </div>
        <p className="max-w-md text-sm text-slate-700">
          Space, machines, mentors and a community, from the first sketch to a registered company.
        </p>
      </div>
      {/* Compact cards: an icon beside a short description. */}
      <Stagger className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {offers.map(({ icon: Icon, title, text, to, cta }) => (
          <StaggerItem key={title}>
            <Link
              to={to}
              className="group flex h-full gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lift"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-slate-200/70 transition-transform duration-300 group-hover:scale-105">
                <Icon className="text-[30px]" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <h3 className="font-bold text-ink">{title}</h3>
                <p className="mt-1 line-clamp-2 flex-1 text-[13px] leading-snug text-slate-700">{text}</p>
                <span className="mt-2 inline-flex items-center gap-1 text-[13px] font-bold text-primary">
                  {cta}
                  <ArrowUpRight
                    size={14}
                    className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </span>
              </div>
            </Link>
          </StaggerItem>
        ))}
      </Stagger>
    </Panel>
  );
}
