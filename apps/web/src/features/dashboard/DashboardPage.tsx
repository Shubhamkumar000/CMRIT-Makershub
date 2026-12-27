import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, CalendarClock, LayoutDashboard, LogOut, Plus, Rocket, UserRound } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { isMsmeOwner } from "@/features/auth/user-helpers";
import { MyBookings } from "@/features/bookings/components/MyBookings";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { MyApplications } from "@/features/applications/components/MyApplications";
import { mentorsAPI } from "@/features/mentors/api";
import { MentoringTab } from "@/features/mentors/MentoringTab";
import { startupsAPI } from "@/features/startups/api";
import { imageUrl } from "@/lib/media";
import { MyTickets } from "@/features/tickets/components/MyTickets";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "bookings", label: "Bookings" },
  { id: "tickets", label: "Tickets" },
  { id: "incubation", label: "Incubation" },
  { id: "mentoring", label: "Mentoring" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const isTab = (value: string | null): value is Tab => TABS.some((tab) => tab.id === value);

const ROLE_LABEL: Record<string, string> = {
  founder: "Founder",
  cofounder: "Co-founder",
  member: "Team",
  mentor: "Mentor",
};

// The member's home: their bookings, tickets and incubation application. The tab is in the URL (?tab=tickets), so
// notifications and links can open the right one.
export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab: Tab = isTab(params.get("tab")) ? (params.get("tab") as Tab) : "bookings";
  const myStartups = useQuery({ queryKey: ["startups", "mine"], queryFn: startupsAPI.mine });
  // The Mentoring tab is shown to mentors listed by the incubation centre.
  const mentoring = useQuery({ queryKey: ["mentoring"], queryFn: mentorsAPI.me });
  const tabs = TABS.filter((t) => t.id !== "mentoring" || mentoring.data?.mentor || tab === "mentoring");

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
            <Button
              size="sm"
              variant="outline"
              className={headerButton}
              onClick={() => navigate("/profile")}
              aria-label="My profile"
            >
              <UserRound size={16} />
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
        {isMsmeOwner(user) && (
          <Link
            to="/business"
            className="mb-8 flex items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 transition hover:shadow-md"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Building2 size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Your business</span>
              <span className="text-sm text-emerald-900/80">Support requests, meetings and messages</span>
            </span>
            <span className="flex items-center gap-1 text-sm font-semibold">
              Business dashboard <ArrowRight size={16} />
            </span>
          </Link>
        )}
        {(myStartups.data?.startups.length ?? 0) > 0 && (
          <section className="mb-8 space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Your startups</h2>
            {myStartups.data!.startups.map((s) => (
              <Link
                key={s.id}
                to={`/startup/${s.slug}`}
                className="flex items-center gap-4 rounded-2xl bg-gradient-to-r from-[#163a6b] to-primary p-4 text-white shadow-md transition hover:shadow-lg"
              >
                {s.logo ? (
                  <img src={imageUrl(s.logo, 96)} alt="" className="h-12 w-12 rounded-xl bg-white object-cover" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
                    <Rocket size={22} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{s.name}</span>
                  <span className="text-sm text-white/80">
                    {ROLE_LABEL[s.viewerRole] ?? ""}
                    {s.unreadMessages > 0 ? ` · ${s.unreadMessages} new messages` : ""}
                    {s.weeklyUpdateOverdue && s.viewerRole !== "mentor" ? " · weekly update overdue" : ""}
                  </span>
                </span>
                <span className="hidden items-center gap-1 text-sm font-semibold sm:flex">
                  Startup dashboard <ArrowRight size={16} />
                </span>
              </Link>
            ))}
          </section>
        )}
        <div className="mb-6 flex gap-1 overflow-x-auto border-b border-border" role="tablist">
          {tabs.map(({ id, label }) => (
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
        {tab === "incubation" && <MyApplications />}
        {tab === "mentoring" && <MentoringTab />}
      </main>
    </div>
  );
}
