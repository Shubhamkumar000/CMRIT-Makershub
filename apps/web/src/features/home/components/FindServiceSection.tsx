import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Clock,
  Cog,
  Cpu,
  DoorOpen,
  Monitor,
  Printer,
  ScanLine,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { SectionHeading, Stagger, StaggerItem } from "@/components/motion";
import { inventoryAPI } from "@/features/inventory/api";

const MAX_CATEGORIES = 7;

// A fitting icon for a category name; categories are typed by the admin, so match loosely.
const ICONS: Array<[RegExp, LucideIcon]> = [
  [/print/i, Printer],
  [/laser|cut/i, ScanLine],
  [/cnc|mill|lathe/i, Cog],
  [/electr|pcb|solder/i, Cpu],
  [/comput|pc|design/i, Monitor],
  [/room|space|hall/i, DoorOpen],
];
const iconFor = (category: string) => ICONS.find(([pattern]) => pattern.test(category))?.[1] ?? Wrench;

// Bookable categories come from the inventory, so new kinds of equipment show up here on their own.
const FindServiceSection = () => {
  const navigate = useNavigate();
  const items = useQuery({ queryKey: ["inventory", "bookable"], queryFn: () => inventoryAPI.list({ bookable: true }) });
  const all = items.data?.items ?? [];
  const categories = [...new Set(all.map((item) => item.category))].slice(0, MAX_CATEGORIES);
  const countIn = (category: string) => all.filter((item) => item.category === category).length;

  return (
    <section id="book" className="relative scroll-mt-20 overflow-hidden bg-ink py-24 text-white lg:py-32">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
      <div className="pointer-events-none absolute -right-40 top-0 h-[30rem] w-[30rem] rounded-full bg-cyan-500/20 blur-[120px]" />
      <div className="relative mx-auto grid max-w-[1400px] items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1fr_1.2fr] lg:px-12">
        <div>
          <SectionHeading
            tone="dark"
            eyebrow="The makerspace"
            title="Find your machine. Book it by the hour."
            description="Explore maker-focused labs, projects and equipment designed to turn ideas into prototypes. Pick a time slot, and it's yours."
          />
          <div className="mt-8 inline-flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-sm text-slate-300">
            <Clock size={18} className="text-cyan-300" />
            Open 8 AM – 4 PM · book up to 7 days ahead
          </div>
        </div>

        <div>
          <Stagger className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {categories.map((category) => {
              const Icon = iconFor(category);
              const count = countIn(category);
              return (
                <StaggerItem key={category}>
                  <button
                    onClick={() => navigate(`/book?category=${encodeURIComponent(category)}`)}
                    className="group flex h-full w-full flex-col items-start gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:border-cyan-400/40 hover:bg-white/[0.08]"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300 ring-1 ring-cyan-400/20 transition-colors group-hover:bg-cyan-400 group-hover:text-ink">
                      <Icon size={20} />
                    </span>
                    <span>
                      <span className="block font-semibold text-white">{category}</span>
                      <span className="text-xs text-slate-400">
                        {count} {count === 1 ? "item" : "items"}
                      </span>
                    </span>
                  </button>
                </StaggerItem>
              );
            })}
            {items.isLoading &&
              [0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-[120px] animate-pulse rounded-2xl bg-white/5" />)}
          </Stagger>
          <button
            onClick={() => navigate("/book")}
            className="group mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-4 text-sm font-bold text-ink transition-all duration-200 hover:bg-cyan-50"
          >
            See everything you can book
            <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </div>
    </section>
  );
};

export default FindServiceSection;
