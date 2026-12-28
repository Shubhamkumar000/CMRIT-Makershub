import { BUSINESS_STATUS_LABELS, type BusinessView } from "@makershub/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Home, Loader2, LogOut } from "lucide-react";
import { Link, Navigate, NavLink, Outlet, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";
import { msmeAPI } from "../api";
import { BusinessContext } from "./context";
import { BUSINESS_SECTIONS, type Section } from "./nav";

// /business: the signed-in owner's business dashboard (the first business if they have several).
export function MyBusinessRedirect() {
  const { data, isLoading } = useQuery({ queryKey: ["businesses", "mine"], queryFn: msmeAPI.mine });
  if (isLoading) return <Loader2 className="mx-auto mt-24 animate-spin text-primary" />;
  const first = data?.businesses[0];
  if (first) return <Navigate to={`/business/${first.id}`} replace />;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <Building2 className="text-primary" size={40} />
      <h1 className="text-xl font-bold">No business dashboard on this account</h1>
      <p className="max-w-md text-muted-foreground">
        Business dashboards are for MSME partners onboarded by the incubation centre. Use the invitation email you
        received, or connect your business first.
      </p>
      <NavLink to="/msme/connect" className="font-semibold text-primary hover:underline">
        Connect your business
      </NavLink>
    </div>
  );
}

// The MSME partner's dashboard: /business/:id/*.
export default function BusinessLayout() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["business", id], queryFn: () => msmeAPI.get(id) });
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
        <p className="text-lg font-semibold">This business dashboard isn't available</p>
        <p className="text-muted-foreground">{errorMessage(query.error)}</p>
        <Button asChild variant="outline">
          <Link to="/">Back to the home page</Link>
        </Button>
      </div>
    );
  }
  const business = query.data.business;
  const base = `/business/${business.id}`;
  const value = {
    business,
    side: "business" as const,
    sectionLink: (section: string) => (section ? `${base}/${section}` : base),
    refresh: () => queryClient.invalidateQueries({ queryKey: ["business", id] }),
    setBusiness: (b: BusinessView) => queryClient.setQueryData(["business", id], { business: b }),
  };
  const link = (s: Section, mobile = false) => {
    const badge = s.badge?.(business);
    return (
      <NavLink
        key={s.path}
        to={s.path ? `${base}/${s.path}` : base}
        end={!s.path}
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
        {!mobile && <s.icon className="shrink-0 text-[20px]" />}
        <span className="truncate">{s.label}</span>
        {badge ? (
          <span className="ml-auto rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold leading-none text-amber-950">
            {badge}
          </span>
        ) : null}
      </NavLink>
    );
  };

  return (
    <BusinessContext.Provider value={value}>
      <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
        <aside className="border-b border-slate-200 bg-white text-ink lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-3 px-4 pt-4 lg:block lg:px-5 lg:pt-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                <Building2 size={22} />
              </div>
              <div className="min-w-0">
                <p className="truncate font-bold leading-tight">{business.businessName}</p>
                <span
                  className={cn(
                    "mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    business.status === "active"
                      ? "bg-accent text-primary"
                      : business.status === "paused"
                        ? "bg-amber-300 text-amber-950"
                        : "bg-slate-100 text-slate-600",
                  )}
                >
                  {BUSINESS_STATUS_LABELS[business.status]}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 lg:mt-4">
              <NotificationBell className="text-slate-600 hover:bg-slate-100" />
              <button
                onClick={() => navigate("/")}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label="Home"
              >
                <Home size={19} />
              </button>
              <button
                onClick={() => void logout().then(() => navigate("/"))}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label="Log out"
                title="Log out"
              >
                <LogOut size={19} />
              </button>
            </div>
          </div>
          <nav className="hidden space-y-0.5 px-3 py-5 lg:block" aria-label="Business sections">
            {BUSINESS_SECTIONS.map((s) => link(s))}
          </nav>
          <p className="hidden px-5 pb-6 text-xs text-slate-500 lg:block">MSME partner · CMRIT Incubation Centre</p>
          <div className="h-4 lg:hidden" />
        </aside>
        <div className="min-w-0">
          <nav
            className="sticky top-0 z-20 flex gap-1.5 overflow-x-auto border-b bg-background/95 px-3 py-2 backdrop-blur lg:hidden"
            aria-label="Business sections"
          >
            {BUSINESS_SECTIONS.map((s) => link(s, true))}
          </nav>
          <main className="mx-auto max-w-5xl px-4 py-6 lg:px-8 lg:py-8">
            <Outlet />
          </main>
        </div>
      </div>
    </BusinessContext.Provider>
  );
}
