import { CalendarClock, LayoutDashboard, LogOut, Plus } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { MyBookings } from "@/features/bookings/components/MyBookings";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { MyApplication } from "@/features/startups/components/MyApplication";
import { MyTickets } from "@/features/tickets/components/MyTickets";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "bookings", label: "Bookings" },
  { id: "tickets", label: "Tickets" },
  { id: "incubation", label: "Incubation" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const isTab = (value: string | null): value is Tab => TABS.some((tab) => tab.id === value);

// The member's home: their bookings, tickets and incubation application. The tab is in the URL (?tab=tickets), so
// notifications and links can open the right one.
export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab: Tab = isTab(params.get("tab")) ? (params.get("tab") as Tab) : "bookings";

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const headerButton = "gap-1.5 border-white/45 bg-black/20 text-white hover:bg-black/35 hover:text-white";

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="My dashboard"
        icon={LayoutDashboard}
        backTo="/"
        width="narrow"
        actions={
          <>
            <NotificationBell className="text-white hover:bg-white/10" />
            <Button
              size="sm"
              variant="outline"
              className={cn(headerButton, "hidden sm:inline-flex")}
              onClick={() => navigate("/book")}
            >
              <CalendarClock size={16} /> Book
            </Button>
            <Button
              size="sm"
              variant="outline"
              className={cn(headerButton, "hidden sm:inline-flex")}
              onClick={() => navigate("/report")}
            >
              <Plus size={16} /> Report issue
            </Button>
            <Button size="sm" variant="outline" className={headerButton} onClick={handleLogout} aria-label="Log out">
              <LogOut size={16} />
            </Button>
          </>
        }
      />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <p className="mb-6 text-muted-foreground">
          Welcome back, <span className="font-semibold text-foreground">{user?.name}</span>.
        </p>
        <div className="mb-6 flex gap-1 border-b border-border" role="tablist">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setParams({ tab: id }, { replace: true })}
              className={cn(
                "-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition-colors",
                tab === id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "bookings" && <MyBookings />}
        {tab === "tickets" && <MyTickets />}
        {tab === "incubation" && <MyApplication />}
      </main>
    </div>
  );
}
