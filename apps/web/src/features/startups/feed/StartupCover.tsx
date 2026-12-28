import { imageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

// A clean cover for a startup that has no photos or videos yet: its logo (or initial), name and tagline on a soft
// CMRIT-blue background.
export function StartupCover({
  name,
  tagline,
  logo,
  sector,
  compact = false,
}: {
  name: string;
  tagline?: string;
  logo?: string;
  sector?: string;
  // For small cards (the directory grid): a smaller badge and the name only, which the card repeats below anyway.
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-accent text-center",
        compact ? "gap-3 p-5" : "gap-4 p-8",
      )}
    >
      {logo ? (
        <img
          src={imageUrl(logo, 300)}
          alt=""
          className={cn(
            "relative bg-white object-cover shadow-md",
            compact ? "h-16 w-16 rounded-2xl" : "h-24 w-24 rounded-3xl",
          )}
        />
      ) : (
        <div
          className={cn(
            "relative flex items-center justify-center bg-primary font-display font-extrabold text-white shadow-md",
            compact ? "h-16 w-16 rounded-2xl text-3xl" : "h-24 w-24 rounded-3xl text-5xl",
          )}
        >
          {name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <div className="relative max-w-md">
        <p
          className={cn(
            "font-display font-extrabold text-ink",
            compact ? "line-clamp-2 text-xl leading-tight" : "line-clamp-3 text-3xl sm:text-4xl",
          )}
        >
          {name}
        </p>
        {tagline && !compact && <p className="mt-2 line-clamp-3 text-base text-slate-600 sm:text-lg">{tagline}</p>}
        {sector && !compact && (
          <p className="mt-4 inline-block rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary">
            {sector}
          </p>
        )}
      </div>
    </div>
  );
}
