import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SectionHeading, Stagger, StaggerItem } from "@/components/motion";
import cmrit1 from "@/assets/cmrit1.jpeg";
import cmrit2 from "@/assets/cmrit2.jpeg";
import cmrit3 from "@/assets/cmrit3.jpeg";
import cmrit4 from "@/assets/cmrit4.jpeg";

const galleryImages = [
  { src: cmrit1, alt: "Reception and lounge of the incubation centre", caption: "Reception & lounge" },
  { src: cmrit2, alt: "Collaborative seating area", caption: "Collaboration zone" },
  { src: cmrit3, alt: "Makerspace lab with 3D printers", caption: "Makerspace lab" },
  { src: cmrit4, alt: "Seminar room set up for an event", caption: "Seminar room" },
];

// Bento layout: one large photo and three smaller ones on wide screens.
const tileClass = ["lg:col-span-2 lg:row-span-2", "", "", "lg:col-span-2"];

const SchoolsSection = () => {
  const [active, setActive] = useState<number | null>(null);
  const step = useCallback(
    (dir: number) => setActive((i) => (i === null ? i : (i + dir + galleryImages.length) % galleryImages.length)),
    [],
  );

  useEffect(() => {
    if (active === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [active, step]);

  return (
    <section id="gallery" className="relative bg-white py-24 lg:py-32">
      <div className="mx-auto max-w-[1400px] px-5 sm:px-8 lg:px-12">
        <SectionHeading
          eyebrow="Inside the centre"
          title="Spaces built for making, meeting and momentum"
          description="Labs, lounges and rooms designed for teams to prototype, pitch and grow."
        />
        <Stagger className="mt-12 grid auto-rows-[220px] grid-cols-1 gap-4 sm:grid-cols-2 lg:auto-rows-[260px] lg:grid-cols-4">
          {galleryImages.map((image, index) => (
            <StaggerItem key={image.src} className={tileClass[index]}>
              <button
                onClick={() => setActive(index)}
                className="group relative h-full w-full overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-slate-900/5"
                aria-label={`Open photo: ${image.caption}`}
              >
                <img
                  src={image.src}
                  alt={image.alt}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-110"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/0 to-transparent opacity-80 transition-opacity duration-500 group-hover:opacity-100" />
                <span className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-white">
                  <span className="font-display text-lg font-bold">{image.caption}</span>
                  <span className="flex h-9 w-9 translate-y-2 items-center justify-center rounded-full bg-white/15 opacity-0 backdrop-blur transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                    <Expand size={16} />
                  </span>
                </span>
              </button>
            </StaggerItem>
          ))}
        </Stagger>
      </div>

      <AnimatePresence>
        {active !== null && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/90 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActive(null)}
            role="dialog"
            aria-modal="true"
            aria-label={galleryImages[active].caption}
          >
            <button
              onClick={() => setActive(null)}
              className="absolute right-5 top-5 rounded-full border border-white/30 bg-white/10 p-2.5 text-white transition-colors hover:bg-white/20"
              aria-label="Close photo"
            >
              <X size={22} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                step(-1);
              }}
              className="absolute left-4 rounded-full border border-white/30 bg-white/10 p-3 text-white transition-colors hover:bg-white/20 sm:left-8"
              aria-label="Previous photo"
            >
              <ChevronLeft size={22} />
            </button>
            <motion.figure
              key={active}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35 }}
              className="flex flex-col items-center"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={galleryImages[active].src}
                alt={galleryImages[active].alt}
                className="max-h-[80vh] max-w-[88vw] rounded-2xl object-contain shadow-2xl"
              />
              <figcaption className="mt-4 text-sm font-semibold text-white/80">
                {galleryImages[active].caption} · {active + 1} / {galleryImages.length}
              </figcaption>
            </motion.figure>
            <button
              onClick={(e) => {
                e.stopPropagation();
                step(1);
              }}
              className="absolute right-4 rounded-full border border-white/30 bg-white/10 p-3 text-white transition-colors hover:bg-white/20 sm:right-8"
              aria-label="Next photo"
            >
              <ChevronRight size={22} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

export default SchoolsSection;
