import { motion, MotionConfig, useInView, type HTMLMotionProps } from "motion/react";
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

// Counts a number up in place when it comes into view: "56+" ticks up from a random lower number
// (e.g. 43, 44 … 56+), slowing down as it arrives. Years (like 2019) and words (like "DPIIT") are shown as they are.
export function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px 0px" });
  const match = /^(\d+)(.*)$/.exec(value);
  const target = match && Number(match[1]) < 1900 ? Number(match[1]) : null;
  const suffix = match?.[2] ?? "";
  const [start] = useState(() => (target === null ? 0 : Math.max(0, target - 10 - Math.floor(Math.random() * 7))));
  const [shown, setShown] = useState(start);

  useEffect(() => {
    if (!inView || target === null || start >= target) return;
    let current = start;
    let timer = 0;
    const tick = () => {
      current += 1;
      setShown(current);
      if (current >= target) return;
      // Ease out: quick at first, slower for the last few numbers.
      const remaining = target - current;
      timer = window.setTimeout(tick, remaining > 4 ? 70 : 70 + (5 - remaining) * 60);
    };
    timer = window.setTimeout(tick, 300);
    return () => window.clearTimeout(timer);
  }, [inView, target, start]);

  if (target === null) return <span className={className}>{value}</span>;
  return (
    // Fixed width (the final value's) so the strip doesn't jiggle while counting.
    <span ref={ref} className={cn("inline-block tabular-nums", className)} style={{ minWidth: `${value.length}ch` }}>
      {shown}
      {shown >= target ? suffix : ""}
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
