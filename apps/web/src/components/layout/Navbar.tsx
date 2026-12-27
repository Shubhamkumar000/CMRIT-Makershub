import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Menu, X, LogIn, ChevronDown, User as UserIcon } from "lucide-react";
import cmritLogo from "@/assets/cmrit-logo.png";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { dashboardPathFor, isAdminUser, isMsmeOwner } from "@/features/auth/user-helpers";
import { startupsAPI } from "@/features/startups/api";
import { cn } from "@/lib/utils";

const dropdownMotion = {
  initial: { opacity: 0, y: -6, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -6, scale: 0.97 },
  transition: { duration: 0.18 },
} as const;

const menuItemClass =
  "w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground";

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const [loginMenuOpen, setLoginMenuOpen] = useState(false);
  const [mobileLoginOpen, setMobileLoginOpen] = useState(false);
  const [startupMenuOpen, setStartupMenuOpen] = useState(false);
  const [mobileStartupOpen, setMobileStartupOpen] = useState(false);
  // Clicking anywhere outside the open desktop dropdown closes it (Escape too).
  const menusRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!loginMenuOpen && !startupMenuOpen) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (event instanceof MouseEvent && menusRef.current?.contains(event.target as Node)) return;
      setLoginMenuOpen(false);
      setStartupMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [loginMenuOpen, startupMenuOpen]);
  const navigate = useNavigate();
  // On pages with a dark hero the bar starts see-through over the hero photo and turns solid once the page scrolls.
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // Pages that open with a dark hero under the bar.
  const darkHero = pathname === "/" || pathname === "/msme-hi" || pathname === "/resources";
  const overHero = darkHero && !scrolled && !open;
  // Founders, team members and mentors get a link to each startup dashboard they can open.
  const myStartups = useQuery({
    queryKey: ["startups", "mine"],
    queryFn: startupsAPI.mine,
    enabled: Boolean(user && !isAdminUser(user) && user.profileComplete),
    staleTime: 60_000,
  });

  // Items of the account dropdown: what to show when logged in, and the two login choices otherwise.
  const accountMenuItems: Array<{ label: string; path: string }> = user
    ? [
        { label: "My dashboard", path: dashboardPathFor(user) },
        ...(myStartups.data?.startups ?? []).map((s) => ({
          label: myStartups.data!.startups.length > 1 ? `${s.name} dashboard` : "Startup dashboard",
          path: `/startup/${s.slug}`,
        })),
        ...(isAdminUser(user)
          ? []
          : [
              { label: "Book a slot", path: "/book" },
              { label: "Report an issue", path: "/report" },
              { label: "Apply for incubation", path: "/apply" },
            ]),
        ...(isMsmeOwner(user) ? [{ label: "Business dashboard", path: "/business" }] : []),
        ...(isAdminUser(user) ? [] : [{ label: "My profile", path: "/profile" }]),
      ]
    : [
        { label: "Login", path: "/login" },
        { label: "Admin", path: "/admin/login" },
      ];

  const handleLogout = async () => {
    setOpen(false);
    setLoginMenuOpen(false);
    setMobileLoginOpen(false);
    await logout();
    navigate("/");
  };

  const links = [
    { label: "Home", href: "#home" },
    { label: "About", href: "#about" },
    { label: "Our Services", href: "#services" },
    { label: "MSME - HI", href: "/msme-hi" },
    { label: "Resources", href: "/resources" },
    { label: "Events", href: "#events" },
    { label: "Contact Us", href: "#contact" },
  ];

  const goToSection = (href: string) => {
    if (!href.startsWith("#")) {
      setOpen(false);
      setMobileLoginOpen(false);
      setMobileStartupOpen(false);
      setLoginMenuOpen(false);
      setStartupMenuOpen(false);
      navigate(href);
      return;
    }
    const targetId = href.replace("#", "");

    setOpen(false);
    setMobileLoginOpen(false);
    setMobileStartupOpen(false);
    setLoginMenuOpen(false);
    setStartupMenuOpen(false);

    if (window.location.pathname !== "/") {
      navigate(`/${href}`);
      return;
    }

    if (!targetId) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const section = document.getElementById(targetId);
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const linkClass = cn(
    "group relative flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-2 text-[14px] font-semibold transition-colors",
    overHero
      ? "text-white/85 hover:text-white hover:bg-white/10"
      : "text-slate-700 hover:text-primary hover:bg-primary/5",
  );
  const mobileItemClass =
    "flex w-full items-center justify-between rounded-lg px-2 py-3 text-sm font-semibold text-slate-700 hover:bg-primary/5 hover:text-primary";
  const mobileSubClass =
    "block w-full rounded-lg py-2 pl-4 text-left text-sm font-medium text-slate-600 hover:bg-primary/5 hover:text-primary";

  return (
    // The full menu needs ~1280px; below that the compact (hamburger) menu is used so Login is always reachable.
    <nav
      className={cn(
        "fixed left-0 right-0 top-0 z-50 transition-[background-color,box-shadow,border-color] duration-300",
        overHero
          ? "border-b border-transparent bg-transparent"
          : "border-b border-slate-200/70 bg-white/80 shadow-[0_8px_30px_-12px_rgb(15_23_42/0.18)] backdrop-blur-xl",
      )}
    >
      <div className="mx-auto flex h-[72px] w-full max-w-[1480px] items-center px-4 sm:px-6 lg:px-8">
        <button
          onClick={() => goToSection("#home")}
          className="group flex shrink-0 items-center gap-3 pr-6 text-left"
          aria-label="Go to home"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200/80 transition-transform duration-300 group-hover:scale-105">
            <img src={cmritLogo} alt="CMRIT Logo" className="h-8 w-8 object-contain" />
          </span>
          <span className="leading-tight">
            <span
              className={cn(
                "block font-display text-[15px] font-extrabold tracking-tight sm:text-lg",
                overHero ? "text-white" : "text-slate-900",
              )}
            >
              CMRIT
            </span>
            <span
              className={cn(
                "block text-[11px] font-semibold uppercase tracking-[0.18em] sm:text-xs",
                overHero ? "text-cyan-200" : "text-primary",
              )}
            >
              Incubation Center
            </span>
          </span>
        </button>

        <div ref={menusRef} className="hidden min-w-0 flex-1 items-center justify-end xl:flex">
          <div className="flex items-center gap-0.5">
            {links.map((item) => (
              <button key={item.label} onClick={() => goToSection(item.href)} className={linkClass}>
                {item.label}
              </button>
            ))}

            <div className="relative shrink-0">
              <button
                onClick={() => {
                  setLoginMenuOpen(false);
                  setStartupMenuOpen((prev) => !prev);
                }}
                className={linkClass}
                aria-label="Startups menu"
                aria-expanded={startupMenuOpen}
              >
                Our Startups
                <ChevronDown
                  size={15}
                  className={cn("transition-transform duration-200", startupMenuOpen && "rotate-180")}
                />
              </button>
              <AnimatePresence>
                {startupMenuOpen && (
                  <motion.div
                    {...dropdownMotion}
                    className="absolute right-0 top-full mt-2 w-52 origin-top-right rounded-xl border border-slate-200 bg-white/95 p-1.5 text-foreground shadow-lift backdrop-blur-xl"
                  >
                    <button
                      onClick={() => {
                        setStartupMenuOpen(false);
                        navigate("/startups/feed");
                      }}
                      className={menuItemClass}
                    >
                      Startup feed
                    </button>
                    <button
                      onClick={() => {
                        setStartupMenuOpen(false);
                        navigate("/startups");
                      }}
                      className={menuItemClass}
                    >
                      All startups
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <NotificationBell
              className={cn("mx-1", overHero ? "text-white/85 hover:text-white" : "text-slate-700 hover:text-primary")}
            />
            <div className="relative shrink-0 pl-1">
              <button
                onClick={() => {
                  setStartupMenuOpen(false);
                  setLoginMenuOpen((prev) => !prev);
                }}
                className={cn(
                  "flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-[14px] font-semibold shadow-sm transition-all duration-200 hover:-translate-y-px active:translate-y-0",
                  overHero ? "bg-white text-slate-900 hover:bg-cyan-50" : "bg-slate-900 text-white hover:bg-slate-800",
                )}
                aria-label={user ? "Profile menu" : "Login menu"}
                aria-expanded={loginMenuOpen}
              >
                {user ? <UserIcon size={15} /> : <LogIn size={15} />}
                {user ? (
                  <span className="max-w-[7rem] truncate" title={user.name}>
                    {user.name.split(" ")[0]}
                  </span>
                ) : (
                  "Login"
                )}
                <ChevronDown
                  size={15}
                  className={cn("transition-transform duration-200", loginMenuOpen && "rotate-180")}
                />
              </button>
              <AnimatePresence>
                {loginMenuOpen && (
                  <motion.div
                    {...dropdownMotion}
                    className={cn(
                      "absolute right-0 top-full mt-2 origin-top-right rounded-xl border border-slate-200 bg-white/95 p-1.5 text-foreground shadow-lift backdrop-blur-xl",
                      user ? "w-56" : "w-44",
                    )}
                  >
                    {accountMenuItems.map((item) => (
                      <button
                        key={item.path}
                        onClick={() => {
                          setLoginMenuOpen(false);
                          navigate(item.path);
                        }}
                        className={menuItemClass}
                      >
                        {item.label}
                      </button>
                    ))}
                    {user && (
                      <>
                        <div className="my-1 h-px bg-slate-100" />
                        <button
                          onClick={handleLogout}
                          className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-destructive transition-colors hover:bg-red-50"
                        >
                          Logout
                        </button>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-1 xl:hidden">
          <NotificationBell className={overHero ? "text-white" : "text-slate-800"} />
          <button
            onClick={() => {
              setOpen((prev) => !prev);
              setMobileLoginOpen(false);
            }}
            className={cn(
              "rounded-lg p-2 transition-colors",
              overHero ? "text-white hover:bg-white/10" : "text-slate-800 hover:bg-slate-100",
            )}
            aria-label="Toggle navigation"
            aria-expanded={open}
          >
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28 }}
            className="overflow-hidden border-t border-slate-200/70 bg-white/95 backdrop-blur-xl xl:hidden"
          >
            <div className="max-h-[calc(100vh-72px)] overflow-y-auto px-4 pb-5 pt-2">
              {links.map((item) => (
                <button key={item.label} onClick={() => goToSection(item.href)} className={mobileItemClass}>
                  <span>{item.label}</span>
                </button>
              ))}

              <button onClick={() => setMobileStartupOpen((prev) => !prev)} className={mobileItemClass}>
                <span>Our Startups</span>
                <ChevronDown size={16} className={cn("transition-transform", mobileStartupOpen && "rotate-180")} />
              </button>
              {mobileStartupOpen && (
                <div className="space-y-1 pl-4">
                  <button
                    onClick={() => {
                      setOpen(false);
                      setMobileStartupOpen(false);
                      navigate("/startups/feed");
                    }}
                    className={mobileSubClass}
                  >
                    Startup feed
                  </button>
                  <button
                    onClick={() => {
                      setOpen(false);
                      setMobileStartupOpen(false);
                      navigate("/startups");
                    }}
                    className={mobileSubClass}
                  >
                    All startups
                  </button>
                </div>
              )}

              <div className="mt-2 border-t border-slate-100 pt-2">
                <button onClick={() => setMobileLoginOpen((prev) => !prev)} className={mobileItemClass}>
                  <span className="flex items-center gap-1.5">
                    {user ? <UserIcon size={16} /> : <LogIn size={16} />} {user ? user.name : "Login"}
                  </span>
                  <ChevronDown size={16} className={cn("transition-transform", mobileLoginOpen && "rotate-180")} />
                </button>
                {mobileLoginOpen && (
                  <div className="space-y-1 pl-4">
                    {accountMenuItems.map((item) => (
                      <button
                        key={item.path}
                        onClick={() => {
                          setOpen(false);
                          setMobileLoginOpen(false);
                          navigate(item.path);
                        }}
                        className={mobileSubClass}
                      >
                        {item.label}
                      </button>
                    ))}
                    {user && (
                      <button
                        onClick={handleLogout}
                        className="block w-full rounded-lg py-2 pl-4 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                      >
                        Logout
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

export default Navbar;
