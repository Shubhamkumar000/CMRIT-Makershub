import { Play, Rocket } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

// The floating "Our Startups" button at the bottom right of the home page. Opens the startup feed.
// On phones it slides in once the visitor scrolls, so it doesn't cover the hero's figures.
export function FeedLauncher() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 240);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <Link
      to="/startups/feed"
      className={cn(
        scrolled
          ? "max-sm:translate-y-0 max-sm:opacity-100"
          : "max-sm:pointer-events-none max-sm:translate-y-24 max-sm:opacity-0",
        "group fixed bottom-5 right-5 z-40 flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#1f6fb0] via-primary to-[#65a30d] py-2 pl-2 pr-5 text-white shadow-2xl shadow-primary/40 ring-1 ring-white/30 transition duration-500 hover:scale-[1.03] hover:shadow-primary/60 sm:bottom-7 sm:right-7",
      )}
      aria-label="Open the startup feed"
    >
      <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
        <span className="absolute inset-0 animate-ping rounded-full bg-white/25 [animation-duration:2.4s]" />
        <Play size={18} fill="currentColor" className="relative ml-0.5" />
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-bold">Our Startups</span>
        <span className="hidden text-[11px] font-medium opacity-90 sm:block">Watch their stories</span>
      </span>
      <Rocket
        size={16}
        className="hidden opacity-80 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 sm:block"
      />
    </Link>
  );
}
