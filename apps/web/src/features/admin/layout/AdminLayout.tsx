import {
  BookOpen,
  Building2,
  CalendarClock,
  CalendarRange,
  FileStack,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogOut,
  Package,
  Rocket,
  Settings,
  Users,
  Wrench,
  type LucideIcon,
  Sparkles,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { recommendationsAPI } from "@/features/recommendations/api";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { cn } from "@/lib/utils";

type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: "decisions" };
type NavGroup = { title: string; items: NavItem[] };

const GROUPS: NavGroup[] = [
  { title: "", items: [{ to: "/admin", label: "Overview", icon: LayoutDashboard, end: true }] },
  {
    title: "Incubation",
    items: [
      { to: "/admin/applications", label: "Applications", icon: FileStack },
      { to: "/admin/startups", label: "Startups", icon: Rocket },
      { to: "/admin/mentors", label: "Mentors", icon: GraduationCap },
    ],
  },
  {
    title: "Community",
    items: [
      { to: "/admin/events", label: "Events", icon: CalendarRange },
      { to: "/admin/resources", label: "Resources", icon: BookOpen },
      { to: "/admin/msme", label: "MSME partners", icon: Building2 },
    ],
  },
  {
    title: "Lab",
    items: [
      { to: "/admin/bookings", label: "Bookings", icon: CalendarClock },
      { to: "/admin/tickets", label: "Tickets", icon: Wrench },
      { to: "/admin/decisions", label: "Decisions", icon: Sparkles, badge: "decisions" },
      { to: "/admin/inventory", label: "Inventory", icon: Package },
    ],
  },
  {
    title: "Platform",
    items: [
      { to: "/admin/users", label: "Users", icon: Users },
      { to: "/admin/settings", label: "Settings", icon: Settings },
    ],
  },
];

// The admin area: a grouped sidebar on wide screens, a scrolling bar on phones.
export default function AdminLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { logout } = useAuth();
  // Bookings at risk from faults that need the admin's decision (badge on "Decisions").
  const decisions = useQuery({
    queryKey: ["recommendations", "badge"],
    queryFn: () => recommendationsAPI.list({ status: "needs_decision" }),
    refetchInterval: 60_000,
  });
  const decisionsNeeded = decisions.data?.statusCounts.needs_decision ?? 0;
  // Phones: keep the current section visible in the scrolling bar.
  const mobileNav = useRef<HTMLElement>(null);
  useEffect(() => {
    mobileNav.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);
  const handleLogout = async () => {
    await logout();
    navigate("/admin/login");
  };

  const link = (item: NavItem, mobile = false) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200",
          mobile
            ? isActive
              ? "bg-white/20 text-white"
              : "text-white/80 hover:bg-white/10"
            : isActive
              ? "bg-gradient-to-r from-primary to-cyan-500 text-white shadow-md shadow-primary/25"
              : "text-slate-600 hover:translate-x-0.5 hover:bg-slate-100 hover:text-slate-900",
        )
      }
    >
      <item.icon size={17} />
      {item.label}
      {item.badge === "decisions" && decisionsNeeded > 0 && (
        <span className="ml-auto rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold leading-none text-amber-950">
          {decisionsNeeded}
        </span>
      )}
    </NavLink>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 bg-gradient-to-r from-ink via-[#0b3a4c] to-[#0e7490] text-white shadow-[0_8px_30px_-12px_rgb(15_23_42/0.4)]">
        <div className="flex items-center justify-between gap-4 px-4 py-2.5 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/")}
              className="rounded p-1 hover:bg-white/10"
              aria-label="Go to the website"
            >
              <Home size={20} />
            </button>
            <span className="whitespace-nowrap text-lg font-bold">
              <span className="hidden sm:inline">MakerSpace </span>admin
            </span>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell className="text-white hover:bg-white/10" />
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm hover:bg-white/10"
              aria-label="Log out"
            >
              <LogOut size={16} /> <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </div>
        <nav ref={mobileNav} className="flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden" aria-label="Admin sections">
          {GROUPS.flatMap((g) => g.items).map((item) => link(item, true))}
        </nav>
      </header>
      <div className="lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
        <aside className="hidden min-h-[calc(100vh-52px)] border-r border-slate-200/80 bg-white lg:block">
          <nav
            className="sticky top-[52px] max-h-[calc(100vh-52px)] space-y-5 overflow-y-auto px-3 py-5"
            aria-label="Admin sections"
          >
            {GROUPS.map((group) => (
              <div key={group.title || "top"} className="space-y-0.5">
                {group.title && (
                  <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/80">
                    {group.title}
                  </p>
                )}
                {group.items.map((item) => link(item))}
              </div>
            ))}
          </nav>
        </aside>
        <main className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
