import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { inventoryAPI } from "@/features/inventory/api";

const MAX_CATEGORIES = 7;

// Bookable categories come from the inventory, so new kinds of equipment show up here on their own.
const FindServiceSection = () => {
  const navigate = useNavigate();
  const items = useQuery({ queryKey: ["inventory", "bookable"], queryFn: () => inventoryAPI.list({ bookable: true }) });
  const categories = [...new Set((items.data?.items ?? []).map((item) => item.category))].slice(0, MAX_CATEGORIES);

  return (
    <section id="services" className="relative py-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="bg-card/70 backdrop-blur-xl rounded-3xl p-8 md:p-12 shadow-2xl border border-border/50">
          <div className="grid md:grid-cols-2 gap-10 items-start">
            <div className="text-center md:text-left">
              <h2 className="text-3xl md:text-4xl font-bold text-foreground">Find your Service</h2>
              <p className="mt-4 text-muted-foreground leading-relaxed">
                Explore maker-focused learning paths—hands-on labs, projects, and interdisciplinary programs designed to
                turn ideas into prototypes.
              </p>
              <p className="mt-4 text-sm text-muted-foreground">
                Book machines, rooms and equipment by the hour, 8 AM – 4 PM, up to 7 days ahead.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {categories.map((category) => (
                <button
                  key={category}
                  onClick={() => navigate(`/book?category=${encodeURIComponent(category)}`)}
                  className="rounded-xl py-3 px-4 text-sm font-semibold border transition-all bg-card text-foreground border-border hover:border-primary/40"
                >
                  {category.toUpperCase()}
                </button>
              ))}
              <button
                onClick={() => navigate("/book")}
                className="col-span-2 flex items-center justify-center gap-2 rounded-xl py-3 px-4 text-sm font-semibold bg-primary text-primary-foreground transition-opacity hover:opacity-90"
              >
                SEE EVERYTHING YOU CAN BOOK <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default FindServiceSection;
