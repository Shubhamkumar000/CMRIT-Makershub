import type { CatalogItem } from "@makershub/shared";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, MapPin, Package, Search, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { inventoryAPI } from "@/features/inventory/api";
import { categoryIcon } from "@/features/inventory/category-icon";
import { settingsAPI } from "@/features/settings/api";
import { formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";

const ALL = "All";

function Availability({ item }: { item: CatalogItem }) {
  if (item.capacity === 0)
    return (
      <Badge variant="outline" className="border-destructive/40 text-destructive">
        Out of service
      </Badge>
    );
  if (item.freeNow === null) {
    return (
      <span className="text-xs text-muted-foreground">
        {item.capacity} {item.capacity === 1 ? "unit" : "units"}
      </span>
    );
  }
  return (
    <Badge variant="outline" className={item.freeNow > 0 ? "border-green-300 text-green-700" : "text-muted-foreground"}>
      {item.freeNow > 0 ? `${item.freeNow} of ${item.capacity} free now` : "All in use right now"}
    </Badge>
  );
}

function ItemCard({ item, discount }: { item: CatalogItem; discount: number }) {
  const navigate = useNavigate();
  const Icon = categoryIcon(item.category, item.name);
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-card shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift">
      {item.image ? (
        <div className="h-40 overflow-hidden">
          <img
            src={item.image}
            alt=""
            className="h-40 w-full object-cover transition-transform duration-700 group-hover:scale-105"
            loading="lazy"
          />
        </div>
      ) : (
        <div className="relative flex h-40 items-center justify-center overflow-hidden bg-gradient-to-br from-[#0e7490] via-[#0b4a5e] to-ink">
          <div className="bg-grid absolute inset-0 opacity-60" />
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-cyan-400/30 blur-2xl" />
          <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 text-cyan-200 ring-1 ring-white/20 backdrop-blur transition-transform duration-500 group-hover:scale-110">
            <Icon size={30} />
          </span>
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold leading-snug text-foreground">{item.name}</h3>
          <Availability item={item} />
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Tag size={12} /> {item.category}
          </span>
          {item.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={12} /> {item.location}
            </span>
          )}
        </p>
        {item.description && <p className="line-clamp-2 text-sm text-muted-foreground">{item.description}</p>}
        <div className="mt-auto flex items-end justify-between gap-3 pt-3">
          <div>
            <p className="text-lg font-bold text-foreground">
              {item.pricePerHour ? formatRupees(item.pricePerHour) : "Free"}
              {item.pricePerHour ? <span className="text-sm font-normal text-muted-foreground"> / hour</span> : null}
            </p>
            {discount > 0 && !!item.pricePerHour && (
              <p className="text-xs text-green-700">CMRIT students & faculty: {discount}% off</p>
            )}
          </div>
          <Button onClick={() => navigate(`/book/${item.id}`)} disabled={item.capacity === 0} className="gap-1.5">
            <CalendarClock size={16} /> Book a slot
          </Button>
        </div>
      </div>
    </article>
  );
}

// Everything that can be booked, straight from the inventory: new items appear here as soon as the admin adds them.
export default function BookPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const category = params.get("category") ?? ALL;

  const items = useQuery({ queryKey: ["inventory", "bookable"], queryFn: () => inventoryAPI.list({ bookable: true }) });
  const settings = useQuery({ queryKey: ["settings", "booking"], queryFn: settingsAPI.booking });
  const discount = settings.data?.settings.cmritDiscountPercent ?? 0;

  const all = useMemo(() => items.data?.items ?? [], [items.data]);
  const categories = useMemo(() => [ALL, ...new Set(all.map((item) => item.category))], [all]);
  const visible = all.filter((item) => {
    if (category !== ALL && item.category !== category) return false;
    const q = search.trim().toLowerCase();
    return (
      !q || [item.name, item.category, item.location, item.description].some((text) => text.toLowerCase().includes(q))
    );
  });

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Book a slot"
        subtitle="Machines, rooms and equipment, by the hour"
        icon={CalendarClock}
        backTo="/"
      />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search by name, category or place"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search"
            />
          </div>
          <p className="text-sm text-muted-foreground">Open 8 AM – 4 PM · book up to 7 days ahead</p>
        </div>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Categories">
          {categories.map((name) => (
            <button
              key={name}
              role="tab"
              aria-selected={category === name}
              onClick={() => setParams(name === ALL ? {} : { category: name }, { replace: true })}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                category === name
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:border-primary/40",
              )}
            >
              {name}
            </button>
          ))}
        </div>

        {items.isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-80 rounded-2xl" />
            ))}
          </div>
        ) : items.isError ? (
          <p className="py-16 text-center text-muted-foreground">
            Could not load the catalogue. Please refresh the page.
          </p>
        ) : visible.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground">
            <Package size={40} className="mx-auto mb-3 opacity-30" />
            {all.length === 0 ? "Nothing is open for booking yet." : "Nothing matches your search."}
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((item) => (
              <ItemCard key={item.id} item={item} discount={discount} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
