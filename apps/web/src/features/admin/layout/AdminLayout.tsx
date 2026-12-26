import {
  Building2,
  CalendarClock,
  CalendarPlus,
  ClipboardList,
  FileStack,
  GraduationCap,
  Home,
  LogOut,
  Package,
  Rocket,
  Settings,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { cn } from "@/lib/utils";

type NavItem = { to: string; label: string; icon: LucideIcon };

const NAV: NavItem[] = [
  { to: "/admin/applications", label: "Applications", icon: FileStack },
  { to: "/admin/startups", label: "Startups", icon: Rocket },
  { to: "/admin/mentors", label: "Mentors", icon: GraduationCap },
  { to: "/admin/bookings", label: "Bookings", icon: CalendarClock },
  { to: "/admin/tickets", label: "Tickets", icon: Wrench },
  { to: "/admin/inventory", label: "Inventory", icon: Package },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

// Modules not yet moved to their own admin pages (Phase 3.5 onwards) stay on the older dashboard's tabs.
const LEGACY_NAV: NavItem[] = [
  { to: "/admin/dashboard?tab=events", label: "Events", icon: CalendarPlus },
  { to: "/admin/dashboard?tab=resources", label: "Resources", icon: ClipboardList },
  { to: "/admin/dashboard?tab=msme", label: "MSME", icon: Building2 },
];

const linkClass = (active: boolean) =>
  cn(
    "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
    active ? "bg-white/15 text-white" : "text-white/75 hover:bg-white/10 hover:text-white",
  );

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();
  const legacyActive = (to: string) => location.pathname + location.search === to;

  const handleLogout = async () => {
    await logout();
    navigate("/admin/login");
  };

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="sticky top-0 z-30 bg-primary text-primary-foreground shadow">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 pt-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/")}
              className="rounded p-1 hover:bg-white/10"
              aria-label="Go to the website"
            >
              <Home size={20} />
            </button>
            <span className="text-lg font-bold">MakerSpace admin</span>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell className="text-white hover:bg-white/10" />
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm hover:bg-white/10"
            >
              <LogOut size={16} /> Log out
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2" aria-label="Admin sections">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => linkClass(isActive)}>
              <Icon size={16} /> {label}
            </NavLink>
          ))}
          <span className="mx-1 my-2 w-px shrink-0 bg-white/20" aria-hidden />
          {LEGACY_NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={() => linkClass(legacyActive(to))}>
              <Icon size={16} /> {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
