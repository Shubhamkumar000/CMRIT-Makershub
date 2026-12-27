import { ArrowLeft, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { useBack } from "@/hooks/useBack";

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  // Where the back arrow goes; defaults to the previous page.
  backTo?: string;
  actions?: ReactNode;
  width?: "narrow" | "wide";
};

// The dark gradient bar at the top of member pages.
export function PageHeader({ title, subtitle, icon: Icon, backTo, actions, width = "wide" }: PageHeaderProps) {
  const navigate = useNavigate();
  const goBack = useBack("/");
  return (
    <header className="relative overflow-hidden bg-gradient-to-r from-ink via-[#0b3a4c] to-[#0e7490] text-white">
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:linear-gradient(to_right,transparent,black_40%)]" />
      <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-cyan-400/25 blur-3xl" />
      <div
        className={`relative mx-auto flex items-center justify-between gap-4 px-4 py-5 ${width === "narrow" ? "max-w-3xl" : "max-w-6xl"}`}
      >
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45 }}
          className="flex min-w-0 items-center gap-3"
        >
          <button
            onClick={() => (backTo ? navigate(backTo) : goBack())}
            className="shrink-0 rounded-xl border border-white/15 bg-white/10 p-2 backdrop-blur transition-colors hover:bg-white/20"
            aria-label="Back"
          >
            <ArrowLeft size={20} />
          </button>
          {Icon && (
            <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-300/25 sm:flex">
              <Icon size={20} />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="truncate font-display text-xl font-bold sm:text-2xl">{title}</h1>
            {subtitle && <p className="truncate text-sm text-slate-300">{subtitle}</p>}
          </div>
        </motion.div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
