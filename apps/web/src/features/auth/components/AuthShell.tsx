import { motion } from "motion/react";
import { ArrowLeft, CalendarClock, Lightbulb, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import cmritLogo from "@/assets/cmrit-logo.png";
import campusBg from "@/assets/campus-bg.jpg";

const points = [
  { icon: CalendarClock, text: "Book machines, labs and rooms by the hour" },
  { icon: Lightbulb, text: "Apply for incubation and track your application" },
  { icon: UsersRound, text: "Work with mentors and your startup team" },
];

// Split layout for the sign-in pages: a brand panel on wide screens, the form on the right.
export function AuthShell({
  children,
  title = "Build what's next at CMRIT.",
  subtitle = "One place for the makerspace, incubation and your startup journey.",
  wide = false,
}: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  wide?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-primary text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-between lg:p-12">
        <img src={campusBg} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[hsl(207_68%_30%/0.72)]" />

        <button
          onClick={() => navigate("/")}
          className="relative flex w-fit items-center gap-3"
          aria-label="Go to home"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white">
            <img src={cmritLogo} alt="" className="h-9 w-9 object-contain" />
          </span>
          <span className="text-left leading-tight">
            <span className="block font-display text-lg font-extrabold">CMRIT</span>
            <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-sky-200">
              Incubation Center
            </span>
          </span>
        </button>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="relative max-w-md"
        >
          <h2 className="font-display text-4xl font-extrabold leading-[1.1] xl:text-5xl">{title}</h2>
          <p className="mt-4 text-lg text-white/85">{subtitle}</p>
          <ul className="mt-10 space-y-4">
            {points.map(({ icon: Icon, text }, i) => (
              <motion.li
                key={text}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, delay: 0.3 + i * 0.1 }}
                className="flex items-center gap-3 text-white"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/25">
                  <Icon size={18} />
                </span>
                {text}
              </motion.li>
            ))}
          </ul>
        </motion.div>

        <p className="relative text-sm text-white/70">MSME Host Institute · Government of India</p>
      </aside>

      <main className="flex min-h-screen flex-col px-4 py-8 sm:px-8 lg:py-12">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate("/")}
            className="flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft size={16} /> Back to Home
          </button>
          <span className="flex items-center gap-2 lg:hidden">
            <img src={cmritLogo} alt="" className="h-8 w-8 object-contain" />
            <span className="font-display text-sm font-extrabold text-ink">CMRIT</span>
          </span>
        </div>
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className={`mx-auto my-auto w-full py-8 ${wide ? "max-w-xl" : "max-w-md"}`}
        >
          {children}
        </motion.div>
      </main>
    </div>
  );
}
