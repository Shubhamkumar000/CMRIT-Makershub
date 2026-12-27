import { AnimatePresence, motion, MotionConfig, useInView, type HTMLMotionProps } from "motion/react";
import { forwardRef, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { EASE, staggerChild, staggerParent } from "./tokens";

// Honours the visitor's "reduce motion" setting for every animation below.
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.6, ease: EASE }}>
      {children}
    </MotionConfig>
  );
}

type RevealProps = HTMLMotionProps<"div"> & { delay?: number; y?: number; once?: boolean };

// Fades and lifts its content into place the first time it scrolls into view.
export function Reveal({ delay = 0, y = 24, once = true, children, ...rest }: RevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, margin: "-80px 0px" }}
      transition={{ duration: 0.7, ease: EASE, delay }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

// Children wrapped in <StaggerItem> appear one after another when the group scrolls into view.
export const Stagger = forwardRef<HTMLDivElement, HTMLMotionProps<"div">>(function Stagger(
  { children, className, ...rest },
  ref,
) {
  return (
    <motion.div
      ref={ref}
      variants={staggerParent}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-60px 0px" }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
});

export function StaggerItem({ children, className, ...rest }: HTMLMotionProps<"div">) {
  return (
    <motion.div variants={staggerChild} className={className} {...rest}>
      {children}
    </motion.div>
  );
}

// Steps up to a number when it comes into view: "56+" shows 42 → 47 → 51 → 56+, each new value rolling in.
// Years step up from a few years earlier; text that is not a number (like "DPIIT") is shown as it is.
const STEP_MS = 420;

export function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px 0px" });
  const match = /^(\d+)(.*)$/.exec(value);
  const target = match ? Number(match[1]) : null;
  const suffix = match?.[2] ?? "";
  const steps =
    target === null
      ? [value]
      : [0, 1, 2, 3].map((i) => {
          const from = Math.max(0, target - Math.max(4, Math.round(target > 1900 ? 12 : target / 4)));
          return `${Math.round(from + ((target - from) * i) / 3)}${i === 3 ? suffix : ""}`;
        });
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!inView || steps.length === 1 || index >= steps.length - 1) return;
    const timer = window.setTimeout(() => setIndex((i) => i + 1), index === 0 ? 250 : STEP_MS);
    return () => window.clearTimeout(timer);
  }, [inView, index, steps.length]);

  return (
    <span ref={ref} className={cn("relative inline-flex overflow-hidden tabular-nums", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={steps[index]}
          initial={{ y: "70%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "-70%", opacity: 0 }}
          transition={{ duration: 0.32, ease: EASE }}
        >
          {steps[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

// Small label + large title + optional text, used to open each section of the public pages.
export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  tone = "light",
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  tone?: "light" | "dark";
  className?: string;
}) {
  return (
    <Reveal className={cn(align === "center" && "mx-auto text-center", "max-w-3xl", className)}>
      {eyebrow && (
        <p
          className={cn(
            "inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em]",
            tone === "dark" ? "text-sky-300" : "text-primary",
          )}
        >
          <span className={cn("h-px w-6", tone === "dark" ? "bg-sky-300/70" : "bg-primary/60")} />
          {eyebrow}
        </p>
      )}
      <h2
        className={cn(
          "mt-3 text-3xl font-extrabold leading-[1.18] sm:text-4xl lg:text-[2.75rem]",
          tone === "dark" ? "text-white" : "text-foreground",
        )}
      >
        {title}
      </h2>
      {description && (
        <p
          className={cn(
            "mt-4 text-base leading-relaxed sm:text-lg",
            tone === "dark" ? "text-slate-300" : "text-muted-foreground",
          )}
        >
          {description}
        </p>
      )}
    </Reveal>
  );
}

// A soft fade between pages. Opacity only: a transform here would break the fixed navigation bar.
export function RouteFade({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <motion.div key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
      {children}
    </motion.div>
  );
}
