import { STARTUP_STATUS_LABELS, type StartupView } from "@makershub/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Home, Loader2 } from "lucide-react";
import { NavLink, Outlet, useNavigate, useParams } from "react-router-dom";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { errorMessage } from "@/lib/format";
import { imageUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import { startupsAPI } from "../api";
import { StartupContext } from "./context";
import { SECTIONS, type Section } from "./sections";

const statusTone: Record<string, string> = {
  incubating: "bg-accent text-primary",
  graduated: "bg-amber-300 text-amber-950",
  discontinued: "bg-slate-100 text-slate-600",
};

// The startup dashboard for the team and its mentors: /startup/:slug/*.
export default function StartupLayout() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["startup", slug], queryFn: () => startupsAPI.get(slug) });

  if (query.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-primary" size={32} />
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-semibold">This startup dashboard isn't available</p>
        <p className="text-muted-foreground">{errorMessage(query.error)}</p>
        <button className="font-semibold text-primary hover:underline" onClick={() => navigate("/dashboard")}>
          Go to my dashboard
        </button>
      </div>
    );
  }

  const startup = query.data.startup;
  const base = `/startup/${startup.slug}`;
  const sections = SECTIONS.filter((s) => !s.show || s.show(startup));
  const contextValue = {
    startup,
    ref: startup.id,
    role: startup.viewerRole,
    basePath: base,
    sectionLink: (section: string) => (section ? `${base}/${section}` : base),
    refresh: () => queryClient.invalidateQueries({ queryKey: ["startup", slug] }),
    setStartup: (next: StartupView) => queryClient.setQueryData(["startup", slug], { startup: next }),
  };

  const navLink = (section: Section, mobile = false) => {
    const badge = section.badge?.(startup);
    return (
      <NavLink
        key={section.path}
        to={section.path ? `${base}/${section.path}` : base}
        end={!section.path}
        className={({ isActive }) =>
          cn(
            "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            mobile
              ? isActive
                ? "bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground"
              : isActive
                ? "bg-accent font-semibold text-ink"
                : "text-slate-700 hover:bg-slate-100 hover:text-ink",
          )
        }
      >
        {/* Icons only in the side menu: the colour icons share gradient ids, and a hidden copy would blank them. */}
        {!mobile && <section.icon className="shrink-0 text-[20px]" />}
        <span className="truncate">{section.label}</span>
        {badge ? (
          <span className="ml-auto rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold leading-none text-amber-950">
            {badge}
          </span>
        ) : null}
      </NavLink>
    );
  };

  return (
    <StartupContext.Provider value={contextValue}>
      <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
        {/* Sidebar (desktop) / header (mobile) */}
        <aside className="border-b border-slate-200 bg-white text-ink lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-3 px-4 pt-4 lg:block lg:px-5 lg:pt-6">
            <div className="flex min-w-0 items-center gap-3">
              {startup.logo ? (
                <img
                  src={imageUrl(startup.logo, 120)}
                  alt=""
                  className="h-11 w-11 shrink-0 rounded-xl bg-white object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-lg font-extrabold text-white">
                  {startup.name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-bold leading-tight">{startup.name}</p>
                <span
                  className={cn(
                    "mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    statusTone[startup.status],
                  )}
                >
                  {STARTUP_STATUS_LABELS[startup.status]}
                  {startup.viewerRole === "mentor" ? " · You mentor" : ""}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 lg:mt-4">
              <NotificationBell className="text-slate-600 hover:bg-slate-100" />
              <button
                onClick={() => navigate("/dashboard")}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label="My dashboard"
              >
                <Home size={19} />
              </button>
            </div>
          </div>
          <nav className="hidden space-y-0.5 px-3 py-5 lg:block" aria-label="Startup sections">
            {sections.map((s) => navLink(s))}
          </nav>
          <p className="hidden px-5 pb-6 text-xs text-slate-500 lg:block">CMRIT Incubation Centre</p>
          <div className="h-4 lg:hidden" />
        </aside>

        <div className="min-w-0">
          <nav
            className="sticky top-0 z-20 flex gap-1.5 overflow-x-auto border-b bg-background/95 px-3 py-2 backdrop-blur lg:hidden"
            aria-label="Startup sections"
          >
            {sections.map((s) => navLink(s, true))}
          </nav>
          {startup.status === "discontinued" && (
            <div className="border-b bg-muted px-4 py-2 text-center text-sm text-muted-foreground">
              This startup has been discontinued. Its history stays here to read.
            </div>
          )}
          <main className="mx-auto max-w-5xl px-4 py-6 lg:px-8 lg:py-8">
            <Outlet />
          </main>
        </div>
      </div>
    </StartupContext.Provider>
  );
}
