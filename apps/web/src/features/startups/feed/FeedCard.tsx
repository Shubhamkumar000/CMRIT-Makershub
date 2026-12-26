import { STARTUP_STATUS_LABELS, type FeedCard as FeedCardData, type FeedFounder } from "@makershub/shared";
import { ArrowRight, ChevronDown, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { imageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import { MediaCarousel } from "./MediaCarousel";
import { StartupCover } from "./StartupCover";

const tagStyle = (kind: FeedFounder["kind"]) =>
  kind === "student"
    ? "bg-sky-100 text-sky-800"
    : kind === "faculty"
      ? "bg-violet-100 text-violet-800"
      : "bg-slate-100 text-slate-700";

export function FounderLine({ founders, className }: { founders: FeedFounder[]; className?: string }) {
  if (founders.length === 0) return null;
  const [first, ...others] = founders;
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm", className)}>
      <span className="truncate font-semibold">
        {first!.name}
        {others.length > 0 && (
          <span className="font-normal opacity-70">
            {" "}
            & {others.length === 1 ? others[0]!.name : `${others.length} others`}
          </span>
        )}
      </span>
      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold", tagStyle(first!.kind))}>
        {first!.tag}
      </span>
    </div>
  );
}

type Props = {
  startup: FeedCardData;
  active: boolean;
  onConnect: () => void;
  // The next startup in the feed (laptops show a "next" hint at the bottom of the panel).
  next?: { name: string; onGo: () => void } | null;
};

// One startup in the feed. Phones: a full-screen card, the top three quarters photos and videos, the bottom quarter
// the name, founder and actions. Laptops: the media and the details side by side, filling the screen.
export function FeedCard({ startup, active, onConnect, next }: Props) {
  return (
    <article
      className="relative flex h-[100dvh] w-full snap-start snap-always flex-col bg-black lg:h-[calc(100dvh-4rem)] lg:flex-row lg:items-stretch lg:gap-6 lg:bg-transparent lg:px-8 lg:py-6 xl:gap-8 xl:px-12"
      aria-label={startup.name}
    >
      <MediaCarousel
        media={startup.media}
        active={active}
        label={`${startup.name} photos and videos`}
        className="min-h-0 flex-[3] lg:flex-1 lg:rounded-3xl lg:shadow-2xl lg:shadow-black/40"
        soundButtonClassName="top-16 lg:top-3"
        fallback={<StartupCover name={startup.name} tagline={startup.tagline} logo={startup.logo} />}
      />

      <div className="relative flex min-h-[25%] flex-1 flex-col justify-between gap-3 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 text-slate-900 lg:w-[400px] lg:flex-none lg:justify-center lg:gap-6 lg:rounded-3xl lg:p-8 lg:shadow-2xl xl:w-[440px]">
        <div className="min-w-0 space-y-2 lg:space-y-4">
          <div className="flex items-center gap-3">
            {startup.logo ? (
              <img
                src={imageUrl(startup.logo, 120)}
                alt=""
                className="h-10 w-10 shrink-0 rounded-xl border object-cover lg:h-14 lg:w-14"
              />
            ) : null}
            <div className="min-w-0">
              <h2 className="truncate text-xl font-extrabold tracking-tight lg:text-3xl">{startup.name}</h2>
              {startup.tagline && (
                <p className="line-clamp-1 text-sm text-slate-600 lg:line-clamp-3 lg:text-base">{startup.tagline}</p>
              )}
            </div>
          </div>
          <FounderLine founders={startup.founders} />
          {startup.excerpt && (
            <p className="hidden whitespace-pre-line text-[15px] leading-relaxed text-slate-600 lg:line-clamp-6">
              {startup.excerpt}
            </p>
          )}
          <div className="hidden flex-wrap gap-2 lg:flex">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {startup.stage}
            </span>
            {startup.status === "graduated" && (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                {STARTUP_STATUS_LABELS.graduated}
              </span>
            )}
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              CMRIT Incubation Centre
            </span>
          </div>
        </div>

        <div className="space-y-2.5 lg:space-y-3">
          <button
            type="button"
            onClick={onConnect}
            className="flex w-full items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-sm text-slate-400 transition hover:border-primary/40 hover:bg-white"
          >
            <MessageCircle size={17} className="shrink-0 text-slate-400" />
            Say something to the founder…
          </button>
          <div className="flex justify-end">
            <Link
              to={`/startups/${startup.slug}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
            >
              Take a look <ArrowRight size={16} />
            </Link>
          </div>
        </div>
        {next && (
          <button
            type="button"
            onClick={next.onGo}
            className="absolute inset-x-0 bottom-0 hidden items-center justify-center gap-1.5 rounded-b-3xl border-t border-slate-100 py-3 text-xs font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 lg:flex"
          >
            Next: {next.name} <ChevronDown size={14} />
          </button>
        )}
      </div>
    </article>
  );
}
