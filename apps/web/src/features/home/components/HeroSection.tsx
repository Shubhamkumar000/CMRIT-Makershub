import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CalendarClock, ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CountUp } from "@/components/motion";
import { EASE } from "@/components/motion/tokens";
import campusBg from "@/assets/campus-bg.jpg";
import slide1 from "@/assets/slide-1.jpg";
import slide2 from "@/assets/slide-2.jpeg";
import slide3 from "@/assets/slide-3.webp";
import slide4 from "@/assets/slide-4.png";

const slides = [campusBg, slide1, slide2, slide3, slide4];
const SLIDE_MS = 6000;

const stats = [
  { value: "56+", label: "Startups incubated" },
  { value: "2019", label: "Ecosystem began" },
  { value: "DPIIT", label: "Recognised ventures" },
  { value: "MSME", label: "Host Institute" },
];

const headline = ["Where", "bold", "ideas", "become"];

const HeroSection = () => {
  const navigate = useNavigate();
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setCurrent((prev) => (prev + 1) % slides.length), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [current]);

  return (
    <section id="home" className="relative isolate flex min-h-[100svh] flex-col overflow-hidden">
      {/* Campus photos, slowly zooming while they cross-fade. */}
      <AnimatePresence initial={false}>
        <motion.img
          key={current}
          src={slides[current]}
          alt=""
          className="absolute inset-0 -z-20 h-full w-full object-cover"
          initial={{ opacity: 0, scale: 1.08 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 1.4 }, scale: { duration: SLIDE_MS / 1000 + 1.4, ease: "linear" } }}
        />
      </AnimatePresence>
      {/* A light wash on the text side only, so the photos stay clearly visible. */}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-white/90 via-white/65 to-white/5" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-[hsl(210_40%_97%/0.7)] to-transparent" />

      <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col justify-center px-5 pb-10 pt-32 sm:px-8 lg:px-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE }}
          className="inline-flex w-fit items-center gap-2.5 rounded-full border border-primary/20 bg-white/85 px-4 py-1.5 text-xs font-semibold text-ink shadow-sm backdrop-blur sm:text-sm"
        >
          <span className="h-2 w-2 rounded-full bg-secondary" />
          CMRIT Incubation Centre &amp; Makerspace · Bengaluru
        </motion.div>

        <h1 className="mt-7 max-w-4xl font-display text-[2.6rem] font-extrabold leading-[1.05] text-ink sm:text-6xl lg:text-7xl">
          {headline.map((word, i) => (
            <motion.span
              key={word}
              className="mr-[0.25em] inline-block"
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.15 + i * 0.07 }}
            >
              {word}
            </motion.span>
          ))}
          <motion.span
            className="inline-block text-primary"
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.45 }}
          >
            real ventures.
          </motion.span>
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: EASE, delay: 0.6 }}
          className="mt-6 max-w-xl text-base font-medium leading-relaxed text-slate-700 sm:text-lg"
        >
          A hands-on innovation hub for building, prototyping and launching. Mentorship, labs and machines, and a
          community that helps students, faculty and founders turn ideas into companies.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: EASE, delay: 0.75 }}
          className="mt-9 flex flex-wrap items-center gap-3"
        >
          <button
            onClick={() => navigate("/apply")}
            className="group inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-primary/25 transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary/90 active:translate-y-0 sm:text-base"
          >
            Apply for incubation
            <ArrowRight size={18} className="transition-transform duration-200 group-hover:translate-x-1" />
          </button>
          <button
            onClick={() => navigate("/book")}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-7 py-3.5 text-sm font-bold text-ink shadow-sm backdrop-blur transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 sm:text-base"
          >
            <CalendarClock size={18} className="text-primary" />
            Book the makerspace
          </button>
        </motion.div>
      </div>

      {/* Key figures on a frosted strip, counting up as the page opens. */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: EASE, delay: 0.9 }}
        className="mx-auto w-full max-w-[1400px] px-5 pb-8 sm:px-8 lg:px-12"
      >
        <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-soft backdrop-blur-md lg:grid-cols-4 lg:divide-x lg:divide-slate-200">
          {stats.map((stat, i) => (
            <div
              key={stat.label}
              className={`px-5 py-5 sm:px-7 sm:py-6 ${i < 2 ? "border-b border-slate-200 lg:border-b-0" : ""} ${i % 2 === 0 ? "border-r border-slate-200 lg:border-r-0" : ""}`}
            >
              <CountUp value={stat.value} className="block font-display text-3xl font-extrabold text-ink sm:text-4xl" />
              <span className="mt-1 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                {stat.label}
              </span>
            </div>
          ))}
        </div>

        <div className="relative mt-6 flex items-center justify-between">
          <button
            onClick={() => document.getElementById("about")?.scrollIntoView({ behavior: "smooth" })}
            className="group inline-flex items-center gap-2 rounded-full bg-white/80 py-1 pl-1 pr-4 text-sm font-semibold text-ink shadow-sm backdrop-blur transition-colors hover:bg-white"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ChevronDown size={16} className="animate-bounce" />
            </span>
            Explore the centre
          </button>
          <div
            className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-2 sm:flex"
            aria-label="Choose photo"
          >
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrent(i)}
                aria-label={`Show photo ${i + 1}`}
                className="relative h-1.5 w-8 overflow-hidden rounded-full bg-white/70 shadow-sm sm:w-10"
              >
                {i === current && (
                  <motion.span
                    key={current}
                    className="absolute inset-y-0 left-0 bg-primary"
                    initial={{ width: "0%" }}
                    animate={{ width: "100%" }}
                    transition={{ duration: SLIDE_MS / 1000, ease: "linear" }}
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </section>
  );
};

export default HeroSection;
