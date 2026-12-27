import { Bot, Cpu, GraduationCap, HeartPulse, Leaf, Rocket, Shield, Sprout, Wrench } from "lucide-react";

// The fields CMRIT startups build in, drifting past slowly under the hero (pauses on hover).
const sectors = [
  { label: "Healthcare", icon: HeartPulse },
  { label: "Agriculture", icon: Sprout },
  { label: "Sustainability", icon: Leaf },
  { label: "Robotics", icon: Bot },
  { label: "Education", icon: GraduationCap },
  { label: "Aerospace", icon: Rocket },
  { label: "Defence", icon: Shield },
  { label: "IoT & electronics", icon: Cpu },
  { label: "Manufacturing", icon: Wrench },
];

export default function SectorsMarquee() {
  const row = [...sectors, ...sectors];
  return (
    <section
      aria-label="Sectors our startups build in"
      className="relative border-y border-white/70 bg-white/80 py-5 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-[1400px] items-center gap-8 px-5 sm:px-8 lg:px-12">
        <p className="hidden shrink-0 text-xs font-bold uppercase tracking-[0.2em] text-slate-500 md:block">
          Building across
        </p>
        <div className="mask-fade-x group relative flex-1 overflow-hidden">
          <div className="flex w-max animate-marquee gap-3 [--marquee-duration:45s] group-hover:[animation-play-state:paused]">
            {row.map(({ label, icon: Icon }, i) => (
              <span
                key={`${label}-${i}`}
                aria-hidden={i >= sectors.length}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-ink shadow-sm"
              >
                <Icon size={16} className="text-primary" />
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
