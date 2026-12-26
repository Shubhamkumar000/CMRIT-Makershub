import type { FounderKind } from "@makershub/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Loader2, Play, Rocket } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import Navbar from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { imageUrl, posterUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../api";
import { FounderLine } from "../feed/FeedCard";

const FILTERS: { value: FounderKind | "all"; label: string }[] = [
  { value: "all", label: "All startups" },
  { value: "student", label: "Student startups" },
  { value: "faculty", label: "Faculty startups" },
  { value: "other", label: "From outside CMRIT" },
];

// All incubated startups as a grid (/startups), for browsing on a big screen.
export default function StartupsDirectoryPage() {
  const [params, setParams] = useSearchParams();
  const kindParam = params.get("kind");
  const kind =
    FILTERS.some((f) => f.value === kindParam) && kindParam !== "all" ? (kindParam as FounderKind) : undefined;
  const feed = useInfiniteQuery({
    queryKey: ["feed", kind ?? "all"],
    queryFn: ({ pageParam }) => startupsAPI.feed({ cursor: pageParam, kind }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const startups = feed.data?.pages.flatMap((p) => p.startups) ?? [];

  return (
    <div className="min-h-screen bg-muted/30">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-28 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Our startups</h1>
            <p className="mt-1 text-muted-foreground">Startups incubated at the CMRIT Incubation Centre.</p>
          </div>
          <Button asChild className="rounded-full">
            <Link to={`/startups/feed${kind ? `?kind=${kind}` : ""}`}>
              <Play size={16} /> Watch the feed
            </Link>
          </Button>
        </div>
        <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setParams(f.value === "all" ? {} : { kind: f.value }, { replace: true })}
              className={cn(
                "shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition",
                (kind ?? "all") === f.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card hover:bg-muted",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {feed.isLoading ? (
          <Loader2 className="mx-auto mt-20 animate-spin text-primary" size={32} />
        ) : startups.length === 0 ? (
          <div className="mt-16 text-center">
            <Rocket className="mx-auto text-muted-foreground" size={44} />
            <p className="mt-3 font-semibold">No startups to show yet.</p>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {startups.map((startup) => {
              const cover = startup.media[0];
              return (
                <Link
                  key={startup.id}
                  to={`/startups/${startup.slug}`}
                  className="group overflow-hidden rounded-2xl border bg-card shadow-sm transition hover:-translate-y-0.5 hover:shadow-xl"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
                    {cover && (
                      <img
                        src={cover.kind === "video" ? posterUrl(cover.url, cover.posterUrl) : imageUrl(cover.url, 640)}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    )}
                    {cover?.kind === "video" && (
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
                        <Play size={11} fill="currentColor" /> Pitch
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5 p-4">
                    <div className="flex items-center gap-2">
                      {startup.logo && (
                        <img
                          src={imageUrl(startup.logo, 64)}
                          alt=""
                          className="h-7 w-7 rounded-lg border object-cover"
                        />
                      )}
                      <h2 className="truncate font-bold">{startup.name}</h2>
                    </div>
                    {startup.tagline && <p className="line-clamp-2 text-sm text-muted-foreground">{startup.tagline}</p>}
                    <FounderLine founders={startup.founders} className="pt-1 text-xs" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
        {feed.hasNextPage && (
          <div className="mt-10 text-center">
            <Button variant="outline" onClick={() => feed.fetchNextPage()} disabled={feed.isFetchingNextPage}>
              {feed.isFetchingNextPage ? <Loader2 className="animate-spin" size={16} /> : null} Show more
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
