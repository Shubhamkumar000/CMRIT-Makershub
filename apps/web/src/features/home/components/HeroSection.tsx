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
    <section id="home" className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-ink text-white">
      {/* Campus photos, slowly zooming out while they cross-fade. */}
      <AnimatePresence initial={false}>
        <motion.img
          key={current}
          src={slides[current]}
          alt=""
          className="absolute inset-0 -z-20 h-full w-full object-cover"
          initial={{ opacity: 0, scale: 1.12 }}
          animate={{ opacity: 0.5, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 1.4 }, scale: { duration: SLIDE_MS / 1000 + 1.4, ease: "linear" } }}
        />
      </AnimatePresence>
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink via-ink/80 to-ink/30" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-transparent to-ink/60" />
      <div className="bg-grid absolute inset-0 -z-10 opacity-60 [mask-image:radial-gradient(ellipse_at_30%_40%,black,transparent_70%)]" />
      <div className="pointer-events-none absolute -left-32 top-24 -z-10 h-[28rem] w-[28rem] animate-float-slow rounded-full bg-cyan-500/25 blur-[110px]" />
      <div className="pointer-events-none absolute -right-24 bottom-24 -z-10 h-[24rem] w-[24rem] animate-float-slower rounded-full bg-lime-400/15 blur-[110px]" />

      <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col justify-center px-5 pb-10 pt-32 sm:px-8 lg:px-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE }}
          className="glass inline-flex w-fit items-center gap-2.5 rounded-full py-1.5 pl-2 pr-4 text-xs font-semibold text-white/90 sm:text-sm"
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="h-2.5 w-2.5 animate-pulse-dot rounded-full bg-lime-400" />
          </span>
          CMRIT Incubation Centre &amp; Makerspace · Bengaluru
        </motion.div>

        <h1 className="mt-7 max-w-4xl font-display text-[2.6rem] font-extrabold leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl xl:text-[5.25rem]">
          {headline.map((word, i) => (
            <motion.span
              key={word}
              className="mr-[0.25em] inline-block"
              initial={{ opacity: 0, y: 40, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.8, ease: EASE, delay: 0.15 + i * 0.08 }}
            >
              {word}
            </motion.span>
          ))}
          <motion.span
            className="text-gradient inline-block pb-2"
            initial={{ opacity: 0, y: 40, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.9, ease: EASE, delay: 0.5 }}
          >
            real ventures.
          </motion.span>
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: EASE, delay: 0.7 }}
          className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg"
        >
          A hands-on innovation hub for building, prototyping and launching. Mentorship, labs and machines, and a
          community that helps students, faculty and founders turn ideas into companies.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: EASE, delay: 0.85 }}
          className="mt-9 flex flex-wrap items-center gap-3"
        >
          <button
            onClick={() => navigate("/apply")}
            className="group relative inline-flex items-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-cyan-500 to-cyan-400 px-7 py-3.5 text-sm font-bold text-ink shadow-[0_10px_40px_-10px_rgb(34_211_238/0.7)] transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 sm:text-base"
          >
            <span className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-shimmer bg-gradient-to-r from-transparent via-white/50 to-transparent" />
            Apply for incubation
            <ArrowRight size={18} className="transition-transform duration-200 group-hover:translate-x-1" />
          </button>
          <button
            onClick={() => navigate("/book")}
            className="glass inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-bold text-white transition-colors duration-200 hover:bg-white/20 sm:text-base"
          >
            <CalendarClock size={18} />
            Book the makerspace
          </button>
        </motion.div>
      </div>

      {/* Key figures on a frosted strip, counting up as the page opens. */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: EASE, delay: 1 }}
        className="mx-auto w-full max-w-[1400px] px-5 pb-8 sm:px-8 lg:px-12"
      >
        <div className="glass grid grid-cols-2 divide-white/10 overflow-hidden rounded-2xl lg:grid-cols-4 lg:divide-x">
          {stats.map((stat, i) => (
            <div
              key={stat.label}
              className={`px-5 py-5 sm:px-7 sm:py-6 ${i < 2 ? "border-b border-white/10 lg:border-b-0" : ""} ${i % 2 === 0 ? "border-r border-white/10 lg:border-r-0" : ""}`}
            >
              <CountUp value={stat.value} className="block font-display text-3xl font-extrabold sm:text-4xl" />
              <span className="mt-1 block text-xs font-medium uppercase tracking-[0.16em] text-slate-300">
                {stat.label}
              </span>
            </div>
          ))}
        </div>

        <div className="relative mt-6 flex items-center justify-between">
          <button
            onClick={() => document.getElementById("about")?.scrollIntoView({ behavior: "smooth" })}
            className="group inline-flex items-center gap-2 text-sm font-medium text-slate-300 transition-colors hover:text-white"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 transition-colors group-hover:border-white/50">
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
                className="relative h-1 w-8 overflow-hidden rounded-full bg-white/20 sm:w-10"
              >
                {i === current && (
                  <motion.span
                    key={current}
                    className="absolute inset-y-0 left-0 bg-white"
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
