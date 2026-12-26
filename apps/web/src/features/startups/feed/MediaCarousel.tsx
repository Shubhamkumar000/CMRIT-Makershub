import type { MediaItem } from "@makershub/shared";
import { ChevronLeft, ChevronRight, ImageOff, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { imageUrl, posterUrl, videoUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

type Props = {
  media: MediaItem[];
  // Plays the current video only while the carousel is on screen.
  active?: boolean;
  className?: string;
  // "cover" fills the frame (feed); "contain" shows the whole photo on a blurred backdrop.
  fit?: "cover" | "contain";
  rounded?: boolean;
  label: string;
  // Extra classes for the sound button (e.g. to keep it clear of an overlay header).
  soundButtonClassName?: string;
  // Shown when there are no photos or videos.
  fallback?: ReactNode;
};

// Muting is shared across the feed: once someone unmutes, the next videos play with sound.
let preferSound = false;

// Up to 10 photos and videos, swiped sideways. The first slide is usually the founder's pitch video.
export function MediaCarousel({
  media,
  active = true,
  className,
  fit = "contain",
  rounded,
  label,
  soundButtonClassName,
  fallback,
}: Props) {
  const track = useRef<HTMLDivElement>(null);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const [index, setIndex] = useState(0);
  const [muted, setMuted] = useState(!preferSound);

  // Which slide is showing, from the scroll position (works for swipes, arrows and keyboard alike).
  const onScroll = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const next = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    setIndex((prev) => (prev === next ? prev : next));
  }, []);

  const goTo = (i: number) => {
    const el = track.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(media.length - 1, i));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: "smooth" });
  };

  // Play the visible video (muted unless the viewer turned sound on); pause every other one.
  useEffect(() => {
    videos.current.forEach((video, i) => {
      if (!video) return;
      if (active && i === index) {
        video.muted = muted;
        void video.play().catch(() => {
          // Autoplay with sound can be blocked; fall back to muted.
          video.muted = true;
          setMuted(true);
          void video.play().catch(() => undefined);
        });
      } else {
        video.pause();
      }
    });
  }, [active, index, muted, media.length]);

  if (media.length === 0) {
    if (fallback)
      return <div className={cn("relative overflow-hidden", rounded && "rounded-2xl", className)}>{fallback}</div>;
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900 text-white/50",
          rounded && "rounded-2xl",
          className,
        )}
      >
        <ImageOff size={40} />
      </div>
    );
  }

  const current = media[index];

  return (
    <div
      className={cn("group relative overflow-hidden bg-black", rounded && "rounded-2xl", className)}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") goTo(index + 1);
        if (e.key === "ArrowLeft") goTo(index - 1);
      }}
    >
      <div
        ref={track}
        onScroll={onScroll}
        className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {media.map((item, i) => {
          const near = Math.abs(i - index) <= 1;
          return (
            <div
              key={`${item.url}-${i}`}
              className="relative h-full w-full shrink-0 snap-center snap-always overflow-hidden"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${media.length}`}
            >
              {fit === "contain" && near && (
                // A blurred copy fills the frame behind photos and videos that don't match its shape.
                <img
                  src={item.kind === "video" ? posterUrl(item.url, item.posterUrl) : imageUrl(item.url, 400)}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl"
                />
              )}
              {item.kind === "video" ? (
                <video
                  ref={(el) => {
                    videos.current[i] = el;
                  }}
                  src={near ? videoUrl(item.url) : undefined}
                  poster={posterUrl(item.url, item.posterUrl)}
                  playsInline
                  loop
                  muted={muted}
                  preload={i === index ? "auto" : "metadata"}
                  className={cn("relative h-full w-full", fit === "cover" ? "object-cover" : "object-contain")}
                  onClick={(e) => {
                    const video = e.currentTarget;
                    if (video.paused) void video.play();
                    else video.pause();
                  }}
                />
              ) : near ? (
                <img
                  src={imageUrl(item.url, 1600)}
                  alt=""
                  loading={i === 0 ? "eager" : "lazy"}
                  className={cn("relative h-full w-full", fit === "cover" ? "object-cover" : "object-contain")}
                />
              ) : null}
            </div>
          );
        })}
      </div>

      {current?.kind === "video" && (
        <button
          type="button"
          onClick={() => {
            preferSound = muted;
            setMuted(!muted);
          }}
          className={cn(
            "absolute right-3 top-3 z-10 rounded-full bg-black/45 p-2 text-white backdrop-blur transition hover:bg-black/65",
            soundButtonClassName,
          )}
          aria-label={muted ? "Turn sound on" : "Mute"}
        >
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
      )}

      {media.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            className={cn(
              "absolute left-3 top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-white/85 p-2 text-slate-900 shadow-lg transition hover:bg-white md:block",
              index === 0 ? "pointer-events-none opacity-0" : "opacity-0 group-hover:opacity-100",
            )}
            aria-label="Previous"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            className={cn(
              "absolute right-3 top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-white/85 p-2 text-slate-900 shadow-lg transition hover:bg-white md:block",
              index === media.length - 1 ? "pointer-events-none opacity-0" : "opacity-0 group-hover:opacity-100",
            )}
            aria-label="Next"
          >
            <ChevronRight size={20} />
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center gap-1.5">
            {media.map((item, i) => (
              <span
                key={`${item.url}-dot-${i}`}
                className={cn(
                  "h-1.5 rounded-full bg-white shadow transition-all",
                  i === index ? "w-5 opacity-100" : "w-1.5 opacity-60",
                )}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
