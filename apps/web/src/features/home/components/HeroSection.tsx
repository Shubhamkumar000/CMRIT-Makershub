import { AnimatePresence, motion } from "motion/react";
import { MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { EASE } from "@/components/motion/tokens";
import campusBg from "@/assets/campus-bg.jpg";
import slide1 from "@/assets/slide-1.jpg";
import slide2 from "@/assets/slide-2.jpeg";
import slide4 from "@/assets/slide-4.png";

// The fourth slot repeats the first campus photo (the original fourth image file was empty).
const slides = [campusBg, slide1, slide2, campusBg, slide4];
const SLIDE_MS = 6000;

// The campus photos across the whole hero, with a soft white glow behind a compact, high-contrast title block
// at the bottom left.
const HeroSection = () => {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setCurrent((prev) => (prev + 1) % slides.length), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [current]);

  return (
    <section id="home" className="relative bg-white pt-[72px] lg:flex lg:flex-1 lg:flex-col">
      <div className="relative flex min-h-[560px] flex-col lg:block lg:min-h-0 lg:flex-1">
        {/* Photos: top of the screen on phones, the right two-thirds on laptops. */}
        <div className="relative h-[46svh] min-h-[280px] overflow-hidden lg:absolute lg:inset-0 lg:h-auto">
          <AnimatePresence initial={false}>
            <motion.img
              key={current}
              src={slides[current]}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              initial={{ opacity: 0, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ opacity: { duration: 1.2 }, scale: { duration: SLIDE_MS / 1000 + 1.2, ease: "linear" } }}
            />
          </AnimatePresence>
          {/* Phones: fade the photo's bottom edge into the white text area. */}
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent lg:hidden" />
          {/* Laptops: a soft white glow behind the title at the bottom left; the rest of the photo stays clear. */}
          <div className="absolute inset-0 hidden bg-[radial-gradient(ellipse_68%_120%_at_0%_100%,rgb(255_255_255/0.97)_0%,rgb(255_255_255/0.93)_42%,rgb(255_255_255/0.7)_58%,transparent_78%)] lg:block" />
          <div className="absolute bottom-5 right-5 flex items-center gap-1.5" aria-label="Choose photo">
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrent(i)}
                aria-label={`Show photo ${i + 1}`}
                className={`h-1.5 rounded-full shadow transition-all duration-300 ${i === current ? "w-6 bg-white" : "w-1.5 bg-white/60 hover:bg-white"}`}
              />
            ))}
          </div>
        </div>

        {/* Title block, bottom left. */}
        <div className="relative px-5 pb-10 pt-6 sm:px-8 lg:absolute lg:bottom-0 lg:left-[max(0px,calc((100vw-1480px)/2))] lg:max-w-[560px] lg:px-12 lg:pb-14">
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE }}
            className="text-sm font-semibold text-primary"
          >
            CMRIT Incubation Centre &amp; Makerspace
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.08 }}
            className="mt-3 font-display text-[2rem] font-extrabold leading-[1.1] text-slate-950 sm:text-4xl lg:text-[2.6rem]"
          >
            Where bold ideas become real ventures.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.16 }}
            className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-700"
          >
            A hands-on innovation hub for building, prototyping and launching. Mentorship, labs and machines, and a
            community that helps students, faculty and founders turn ideas into companies.
          </motion.p>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            className="mt-6 flex items-center gap-1.5 text-sm text-slate-600"
          >
            <MapPin size={15} className="text-slate-500" /> CMR Institute of Technology, Bengaluru
          </motion.p>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
