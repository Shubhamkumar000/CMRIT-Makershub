import { imageUrl } from "@/lib/media";

// A branded cover for a startup that has no photos or videos yet: its logo (or initial), name and tagline on a
// gradient that is picked from the name, so each startup looks different.
const GRADIENTS = [
  "from-[#0e7490] via-[#0891b2] to-[#155e75]",
  "from-[#4338ca] via-[#6366f1] to-[#312e81]",
  "from-[#047857] via-[#10b981] to-[#064e3b]",
  "from-[#b45309] via-[#f59e0b] to-[#78350f]",
  "from-[#be123c] via-[#f43f5e] to-[#881337]",
  "from-[#6d28d9] via-[#8b5cf6] to-[#4c1d95]",
];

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
  const pick = [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % GRADIENTS.length;
  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br text-center text-white ${compact ? "gap-3 p-5" : "gap-4 p-8"} ${GRADIENTS[pick]}`}
    >
      <div className="pointer-events-none absolute -left-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-20 -right-10 h-72 w-72 rounded-full bg-black/10 blur-2xl" />
      {logo ? (
        <img
          src={imageUrl(logo, 300)}
          alt=""
          className={`relative rounded-3xl bg-white object-cover shadow-xl ${compact ? "h-16 w-16 rounded-2xl" : "h-24 w-24"}`}
        />
      ) : (
        <div
          className={`relative flex items-center justify-center bg-white/15 font-extrabold shadow-xl ring-1 ring-white/30 backdrop-blur ${compact ? "h-16 w-16 rounded-2xl text-3xl" : "h-24 w-24 rounded-3xl text-5xl"}`}
        >
          {name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <div className="relative max-w-md">
        <p
          className={
            compact
              ? "line-clamp-2 text-2xl font-extrabold leading-tight tracking-tight drop-shadow"
              : "line-clamp-3 text-3xl font-extrabold tracking-tight drop-shadow sm:text-4xl"
          }
        >
          {name}
        </p>
        {tagline && !compact && <p className="mt-2 line-clamp-3 text-base text-white/85 sm:text-lg">{tagline}</p>}
        {sector && !compact && (
          <p className="mt-4 inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider">
            {sector}
          </p>
        )}
      </div>
    </div>
  );
}
