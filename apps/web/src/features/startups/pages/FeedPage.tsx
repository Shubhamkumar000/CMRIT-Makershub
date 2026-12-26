import type { FeedCard as FeedCardData, FounderKind } from "@makershub/shared";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowLeft, LayoutGrid, Loader2, Rocket } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import cmritLogo from "@/assets/cmrit-logo.png";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../api";
import { FeedCard } from "../feed/FeedCard";
import { useConnect } from "../feed/useConnect";

const FILTERS: { value: FounderKind | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "student", label: "Students" },
  { value: "faculty", label: "Faculty" },
  { value: "other", label: "Others" },
];

// The startup feed (/startups/feed): incubated startups one after another, like reels. Open to everyone.
export default function FeedPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const kindParam = params.get("kind");
  const kind =
    FILTERS.some((f) => f.value === kindParam) && kindParam !== "all" ? (kindParam as FounderKind) : undefined;
  const focusSlug = params.get("s");
  const scroller = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const feed = useInfiniteQuery({
    queryKey: ["feed", kind ?? "all"],
    queryFn: ({ pageParam }) => startupsAPI.feed({ cursor: pageParam, kind }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  // A shared link or a return from login points at one startup: show it first.
  const focused = useQuery({
    queryKey: ["public-startup", focusSlug],
    queryFn: () => startupsAPI.publicStartup(focusSlug!),
    enabled: Boolean(focusSlug),
    retry: false,
  });

  const startups = useMemo(() => {
    const list: FeedCardData[] = feed.data?.pages.flatMap((p) => p.startups) ?? [];
    const first = focused.data?.startup;
    return first ? [first, ...list.filter((s) => s.id !== first.id)] : list;
  }, [feed.data, focused.data]);

  const connect = useConnect((target) => `/startups/feed?s=${target.slug}&connect=1`);

  // Back from logging in: open the form for the startup they wanted to write to.
  useEffect(() => {
    if (params.get("connect") === "1" && focused.data) {
      connect.open({ slug: focused.data.startup.slug, name: focused.data.startup.name });
      const next = new URLSearchParams(params);
      next.delete("connect");
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused.data]);

  // The card filling the screen is "active": its video plays, the others pause.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveIndex(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll<HTMLElement>("[data-index]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [startups.length]);

  // Load more before the viewer reaches the end.
  useEffect(() => {
    if (activeIndex >= startups.length - 3 && feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
  }, [activeIndex, startups.length, feed]);

  const scrollToIndex = useCallback((index: number) => {
    const target = scroller.current?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (document.querySelector("[role=dialog]")) return;
      if (["ArrowDown", "PageDown", "j"].includes(e.key)) {
        e.preventDefault();
        scrollToIndex(Math.min(activeIndex + 1, startups.length - 1));
      }
      if (["ArrowUp", "PageUp", "k"].includes(e.key)) {
        e.preventDefault();
        scrollToIndex(Math.max(activeIndex - 1, 0));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, startups.length, scrollToIndex]);

  const setKind = (value: FounderKind | "all") => {
    const next = new URLSearchParams();
    if (value !== "all") next.set("kind", value);
    setParams(next, { replace: true });
    scroller.current?.scrollTo({ top: 0 });
    setActiveIndex(0);
  };

  const filterChips = (dark: boolean) => (
    <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
      {FILTERS.map((f) => {
        const on = (kind ?? "all") === f.value;
        return (
          <button
            key={f.value}
            type="button"
            onClick={() => setKind(f.value)}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
              dark
                ? on
                  ? "bg-white text-slate-900"
                  : "bg-black/35 text-white backdrop-blur hover:bg-black/50"
                : on
                  ? "bg-white text-slate-900"
                  : "text-white/75 hover:bg-white/10 hover:text-white",
            )}
          >
            {f.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="h-[100dvh] overflow-hidden bg-black lg:bg-gradient-to-br lg:from-slate-950 lg:via-[#0a2e3a] lg:to-[#0b3b4a]">
      {/* Desktop header */}
      <header className="hidden h-16 items-center justify-between gap-6 border-b border-white/10 px-8 text-white lg:flex xl:px-12">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate("/")}
            className="rounded-full p-2 hover:bg-white/10"
            aria-label="Back to home"
          >
            <ArrowLeft size={20} />
          </button>
          <img src={cmritLogo} alt="CMRIT" className="h-8 w-auto rounded bg-white p-0.5" />
          <div>
            <p className="text-sm font-bold leading-tight">Our Startups</p>
            <p className="text-xs text-white/60">CMRIT Incubation Centre</p>
          </div>
        </div>
        {filterChips(false)}
        <Link
          to="/startups"
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white"
        >
          <LayoutGrid size={16} /> All startups
        </Link>
      </header>

      {/* Mobile overlay header */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/60 to-transparent px-3 pb-6 pt-[max(0.75rem,env(safe-area-inset-top))] lg:hidden">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => navigate("/")}
            className="rounded-full bg-black/35 p-2 text-white backdrop-blur"
            aria-label="Back to home"
          >
            <ArrowLeft size={20} />
          </button>
          {filterChips(true)}
        </div>
      </div>

      <div
        ref={scroller}
        className="relative h-[100dvh] snap-y snap-mandatory overflow-y-auto overscroll-y-contain [scrollbar-width:none] lg:h-[calc(100dvh-4rem)] [&::-webkit-scrollbar]:hidden"
      >
        {feed.isLoading ? (
          <div className="flex h-full items-center justify-center text-white">
            <Loader2 className="animate-spin" size={36} />
          </div>
        ) : startups.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-white">
            <Rocket size={48} className="text-white/60" />
            <h2 className="text-xl font-bold">No startups here yet</h2>
            <p className="max-w-sm text-white/70">
              Incubated startups appear here once the incubation centre approves their profile.
            </p>
            <Link to="/apply" className="mt-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-slate-900">
              Apply to the incubation centre
            </Link>
          </div>
        ) : (
          <>
            {startups.map((startup, index) => (
              <div key={startup.id} data-index={index} className="snap-start">
                <FeedCard
                  startup={startup}
                  active={index === activeIndex}
                  onConnect={() => connect.open({ slug: startup.slug, name: startup.name })}
                  next={
                    startups[index + 1]
                      ? { name: startups[index + 1]!.name, onGo: () => scrollToIndex(index + 1) }
                      : null
                  }
                />
              </div>
            ))}
            {feed.isFetchingNextPage && (
              <div className="flex h-24 items-center justify-center text-white">
                <Loader2 className="animate-spin" />
              </div>
            )}
          </>
        )}
      </div>

      {/* Desktop: position rail and a hint to scroll */}
      {startups.length > 1 && (
        <>
          <div className="pointer-events-none fixed right-3 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-1.5 lg:flex xl:right-4">
            {startups.slice(0, 30).map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => scrollToIndex(i)}
                className={cn(
                  "pointer-events-auto w-1.5 rounded-full bg-white transition-all",
                  i === activeIndex ? "h-6 opacity-100" : "h-1.5 opacity-40 hover:opacity-80",
                )}
                aria-label={`Go to ${s.name}`}
              />
            ))}
          </div>
        </>
      )}
      {connect.dialog}
    </div>
  );
}
