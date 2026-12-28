import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Clock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { SectionHeading, Stagger, StaggerItem } from "@/components/motion";
import { inventoryAPI } from "@/features/inventory/api";
import { Panel } from "@/components/layout/Panel";
import { categoryPhoto } from "@/lib/photos";

const MAX_CATEGORIES = 7;

// Bookable categories come from the inventory, so new kinds of equipment show up here on their own.
const FindServiceSection = () => {
  const navigate = useNavigate();
  const items = useQuery({ queryKey: ["inventory", "bookable"], queryFn: () => inventoryAPI.list({ bookable: true }) });
  const all = items.data?.items ?? [];
  const categories = [...new Set(all.map((item) => item.category))].slice(0, MAX_CATEGORIES);
  const countIn = (category: string) => all.filter((item) => item.category === category).length;

  return (
    <Panel id="book">
      <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
        <div>
          <SectionHeading
            eyebrow="The makerspace"
            title="Find your machine. Book it by the hour."
            description="Explore maker-focused labs, projects and equipment designed to turn ideas into prototypes. Pick a time slot, and it's yours."
          />
          <div className="mt-8 inline-flex items-center gap-3 rounded-2xl border border-primary/15 bg-accent px-5 py-4 text-sm font-medium text-accent-foreground">
            <Clock size={18} className="text-primary" />
            Open 8 AM – 4 PM · book up to 7 days ahead
          </div>
        </div>

        <div>
          <Stagger className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {categories.map((category) => {
              const count = countIn(category);
              return (
                <StaggerItem key={category}>
                  <button
                    onClick={() => navigate(`/book?category=${encodeURIComponent(category)}`)}
                    className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lift"
                  >
                    <span className="block h-24 w-full overflow-hidden bg-slate-100">
                      <img
                        src={categoryPhoto(category)}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    </span>
                    <span className="block px-4 py-3">
                      <span className="block font-semibold text-ink">{category}</span>
                      <span className="text-xs text-slate-500">
                        {count} {count === 1 ? "item" : "items"}
                      </span>
                    </span>
                  </button>
                </StaggerItem>
              );
            })}
            {items.isLoading &&
              [0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-[150px] animate-pulse rounded-2xl bg-slate-100" />
              ))}
          </Stagger>
          <button
            onClick={() => navigate("/book")}
            className="group mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-4 text-sm font-bold text-white shadow-md shadow-primary/20 transition-all duration-200 hover:bg-primary/90"
          >
            See everything you can book
            <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </div>
    </Panel>
  );
};

export default FindServiceSection;
