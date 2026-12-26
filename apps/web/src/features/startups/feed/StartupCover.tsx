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
}: {
  name: string;
  tagline?: string;
  logo?: string;
  sector?: string;
}) {
  const pick = [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % GRADIENTS.length;
  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-center gap-4 bg-gradient-to-br p-8 text-center text-white ${GRADIENTS[pick]}`}
    >
      <div className="pointer-events-none absolute -left-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-20 -right-10 h-72 w-72 rounded-full bg-black/10 blur-2xl" />
      {logo ? (
        <img
          src={imageUrl(logo, 300)}
          alt=""
          className="relative h-24 w-24 rounded-3xl bg-white object-cover shadow-xl"
        />
      ) : (
        <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-white/15 text-5xl font-extrabold shadow-xl ring-1 ring-white/30 backdrop-blur">
          {name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <div className="relative max-w-md">
        <p className="text-3xl font-extrabold tracking-tight drop-shadow sm:text-4xl">{name}</p>
        {tagline && <p className="mt-2 text-base text-white/85 sm:text-lg">{tagline}</p>}
        {sector && (
          <p className="mt-4 inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider">
            {sector}
          </p>
        )}
      </div>
    </div>
  );
}
