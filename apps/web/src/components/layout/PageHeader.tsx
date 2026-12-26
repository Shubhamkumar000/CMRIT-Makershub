import { ArrowLeft, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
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

// The coloured bar at the top of member pages.
export function PageHeader({ title, subtitle, icon: Icon, backTo, actions, width = "wide" }: PageHeaderProps) {
  const navigate = useNavigate();
  const goBack = useBack("/");
  return (
    <header className="bg-primary text-primary-foreground">
      <div
        className={`mx-auto flex items-center justify-between gap-4 px-4 py-4 ${width === "narrow" ? "max-w-3xl" : "max-w-6xl"}`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={() => (backTo ? navigate(backTo) : goBack())}
            className="shrink-0 rounded p-1 hover:bg-white/10"
            aria-label="Back"
          >
            <ArrowLeft size={22} />
          </button>
          {Icon && <Icon size={24} className="shrink-0" />}
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold">{title}</h1>
            {subtitle && <p className="truncate text-sm opacity-80">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
