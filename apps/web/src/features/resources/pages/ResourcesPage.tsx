import { RESOURCE_CATEGORIES } from "@makershub/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, Loader2, PlayCircle, Search, Star } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Footer from "@/components/layout/Footer";
import { CampusBackdrop } from "@/components/layout/CampusBackdrop";
import Navbar from "@/components/layout/Navbar";
import { Input } from "@/components/ui/input";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { imageUrl } from "@/lib/media";
import { resourcePhoto } from "@/lib/photos";
import { cn } from "@/lib/utils";
import { resourcesAPI } from "../api";
import { CATEGORY_ICONS } from "../icons";

// The public library (/resources): guides, schemes, templates and links from the incubation centre. No login.
export default function ResourcesPage() {
  const [params, setParams] = useSearchParams();
  const category = params.get("category") ?? "";
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 300);
  const { data, isLoading } = useQuery({
    queryKey: ["resources", category, q],
    queryFn: () => resourcesAPI.list({ category: category || undefined, search: q || undefined }),
  });
  const resources = data ?? [];

  return (
    <div className="relative min-h-screen">
      <CampusBackdrop />
      <Navbar />
      <header className="pb-16 pt-36">
        <div className="mx-auto max-w-5xl px-4 text-center">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-white/85 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary shadow-sm backdrop-blur">
            <BookOpen size={14} /> Resources
          </p>
          <h1 className="mt-4 text-3xl font-extrabold text-ink sm:text-5xl">Everything you need to build</h1>
          <p className="mx-auto mt-3 max-w-2xl font-medium text-slate-700 sm:text-lg">
            Government schemes, how-to guides, templates and learning material from the CMRIT Incubation Centre.
          </p>
          <div className="relative mx-auto mt-8 max-w-xl">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resources"
              className="h-12 rounded-full border-slate-200 bg-white pl-11 text-base text-slate-900 shadow-lg"
            />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="flex gap-2 overflow-x-auto rounded-2xl border border-white/70 bg-white/90 p-2 shadow-soft backdrop-blur-md [scrollbar-width:none]">
          {["", ...RESOURCE_CATEGORIES].map((c) => {
            const Icon = c ? (CATEGORY_ICONS[c] ?? BookOpen) : Star;
            return (
              <button
                key={c || "all"}
                onClick={() => setParams(c ? { category: c } : {}, { replace: true })}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition",
                  category === c ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                )}
              >
                <Icon size={15} /> {c || "All"}
              </button>
            );
          })}
        </div>
        {isLoading ? (
          <Loader2 className="mx-auto mt-16 animate-spin text-primary" />
        ) : resources.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed bg-card py-16 text-center text-muted-foreground">
            {q || category ? "Nothing matches. Try another search or category." : "Resources will appear here soon."}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {resources.map((r) => {
              const Icon = CATEGORY_ICONS[r.category] ?? BookOpen;
              return (
                <Link
                  key={r.id}
                  to={`/resources/${r.id}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition hover:-translate-y-0.5 hover:shadow-xl"
                >
                  {r.thumbnail ? (
                    <img
                      src={imageUrl(r.thumbnail, 640)}
                      alt=""
                      loading="lazy"
                      className="aspect-[16/9] w-full object-cover"
                    />
                  ) : (
                    <img
                      src={resourcePhoto(r.category)}
                      alt=""
                      loading="lazy"
                      className="aspect-[16/9] w-full object-cover"
                    />
                  )}
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                      <Icon size={13} /> {r.category}
                      {r.featured && (
                        <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Featured
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 line-clamp-2 text-lg font-bold">{r.title}</h2>
                    <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{r.shortDescription}</p>
                    <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold text-primary">
                      {r.videoUrl ? <PlayCircle size={16} /> : null} {r.type === "External Link" ? "Open" : "Read"}
                      <ArrowRight size={15} className="transition group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
