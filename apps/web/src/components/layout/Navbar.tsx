import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Menu, X, LogIn, ChevronDown, User as UserIcon } from "lucide-react";
import cmritLogo from "@/assets/cmrit-logo.png";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { dashboardPathFor, isAdminUser, isMsmeOwner } from "@/features/auth/user-helpers";
import { startupsAPI } from "@/features/startups/api";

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

  return (
    // The full menu needs ~1440px; below that the compact (hamburger) menu is used so Login is always reachable.
    <nav className="fixed top-0 left-0 right-0 z-50 border-b border-[#d4e9f3] bg-[#edf6fa]/95 text-[#1b4353] backdrop-blur-md shadow-sm">
      <div className="mx-auto flex h-[74px] w-full max-w-[1480px] items-center px-4 sm:px-6 lg:px-8 xl:px-10">
        <button
          onClick={() => goToSection("#home")}
          className="flex shrink-0 items-center gap-3 pr-8 text-left"
          aria-label="Go to home"
        >
          <img src={cmritLogo} alt="CMRIT Logo" className="h-9 w-9 object-contain" />
          <span className="whitespace-nowrap text-sm font-semibold tracking-wide text-[#1b4353] sm:text-xl">
            CMRIT INCUBATION CENTER
          </span>
        </button>

        <div ref={menusRef} className="hidden min-w-0 flex-1 items-center min-[1440px]:flex">
          <div className="flex w-full items-center justify-between gap-5 xl:gap-7">
            {links.map((item) => (
              <button
                key={item.label}
                onClick={() => goToSection(item.href)}
                className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[14px] font-semibold text-[#1b4353]/90 transition-colors hover:text-primary xl:text-[15px]"
              >
                {item.label}
              </button>
            ))}

            <div className="relative shrink-0">
              <button
                onClick={() => {
                  setLoginMenuOpen(false);
                  setStartupMenuOpen((prev) => !prev);
                }}
                className="flex items-center gap-1 whitespace-nowrap text-[14px] font-semibold text-[#1b4353]/90 transition-colors hover:text-primary xl:text-[15px]"
                aria-label="Startups menu"
              >
                Our Startups
                <ChevronDown size={16} className={`transition-transform ${startupMenuOpen ? "rotate-180" : ""}`} />
              </button>
              {startupMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-48 rounded-md border border-border bg-card p-1 shadow-lg text-foreground">
                  <button
                    onClick={() => {
                      setStartupMenuOpen(false);
                      navigate("/startups/feed");
                    }}
                    className="w-full rounded px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    Startup feed
                  </button>
                  <button
                    onClick={() => {
                      setStartupMenuOpen(false);
                      navigate("/startups");
                    }}
                    className="w-full rounded px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    All startups
                  </button>
                </div>
              )}
            </div>

            <NotificationBell className="text-[#1b4353]/90 hover:text-primary" />
            <div className="relative shrink-0">
              {user ? (
                <>
                  <button
                    onClick={() => {
                      setStartupMenuOpen(false);
                      setLoginMenuOpen((prev) => !prev);
                    }}
                    className="flex items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold text-[#1b4353]/90 transition-colors hover:text-primary xl:text-[15px]"
                    aria-label="Profile menu"
                  >
                    <UserIcon size={16} />
                    <span className="max-w-[7rem] truncate" title={user.name}>
                      {user.name.split(" ")[0]}
                    </span>
                    <ChevronDown size={16} className={`transition-transform ${loginMenuOpen ? "rotate-180" : ""}`} />
                  </button>
                  {loginMenuOpen && (
                    <div className="absolute right-0 top-full mt-2 w-52 rounded-md border border-border bg-card p-1 shadow-lg text-foreground">
                      {accountMenuItems.map((item) => (
                        <button
                          key={item.path}
                          onClick={() => {
                            setLoginMenuOpen(false);
                            navigate(item.path);
                          }}
                          className="w-full rounded px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent"
                        >
                          {item.label}
                        </button>
                      ))}
                      <button
                        onClick={handleLogout}
                        className="w-full rounded px-3 py-2 text-left text-sm font-medium text-destructive transition-colors hover:bg-accent"
                      >
                        Logout
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setStartupMenuOpen(false);
                      setLoginMenuOpen((prev) => !prev);
                    }}
                    className="flex items-center gap-1.5 whitespace-nowrap text-[14px] font-semibold text-[#1b4353]/90 transition-colors hover:text-primary xl:text-[15px]"
                    aria-label="Login menu"
                  >
                    <LogIn size={16} />
                    Login
                    <ChevronDown size={16} className={`transition-transform ${loginMenuOpen ? "rotate-180" : ""}`} />
                  </button>
                  {loginMenuOpen && (
                    <div className="absolute right-0 top-full mt-2 w-44 rounded-md border border-border bg-card p-1 shadow-lg text-foreground">
                      {accountMenuItems.map((item) => (
                        <button
                          key={item.path}
                          onClick={() => {
                            setLoginMenuOpen(false);
                            navigate(item.path);
                          }}
                          className="w-full rounded px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-1 min-[1440px]:hidden">
          <NotificationBell className="text-[#1b4353]" />
          <button
            onClick={() => {
              setOpen((prev) => !prev);
              setMobileLoginOpen(false);
            }}
            className="p-2 text-[#1b4353]"
            aria-label="Toggle navigation"
          >
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-[#d4e9f3] bg-[#edf6fa] px-4 pb-4 min-[1440px]:hidden text-[#1b4353] shadow-inner">
          {links.map((item) => (
            <button
              key={item.label}
              onClick={() => goToSection(item.href)}
              className="flex w-full items-center justify-between py-3 text-sm font-medium text-[#1b4353]/90 hover:text-primary"
            >
              <span>{item.label}</span>
            </button>
          ))}

          <button
            onClick={() => setMobileStartupOpen((prev) => !prev)}
            className="flex w-full items-center justify-between py-3 text-sm font-medium text-[#1b4353]/90 hover:text-primary"
          >
            <span>Our Startups</span>
            <ChevronDown size={16} className={`transition-transform ${mobileStartupOpen ? "rotate-180" : ""}`} />
          </button>

          {mobileStartupOpen && (
            <div className="pl-6 space-y-1">
              <button
                onClick={() => {
                  setOpen(false);
                  setMobileStartupOpen(false);
                  navigate("/startups/feed");
                }}
                className="block w-full py-2 text-left text-sm font-medium text-[#1b4353]/80 hover:text-primary pl-4"
              >
                Startup feed
              </button>
              <button
                onClick={() => {
                  setOpen(false);
                  setMobileStartupOpen(false);
                  navigate("/startups");
                }}
                className="block w-full py-2 text-left text-sm font-medium text-[#1b4353]/80 hover:text-primary pl-4"
              >
                All startups
              </button>
            </div>
          )}

          {user ? (
            <>
              <button
                onClick={() => setMobileLoginOpen((prev) => !prev)}
                className="flex w-full items-center justify-between py-3 text-sm font-medium text-[#1b4353]/90 hover:text-primary"
              >
                <span className="flex items-center gap-1.5">
                  <UserIcon size={16} /> {user.name}
                </span>
                <ChevronDown size={16} className={`transition-transform ${mobileLoginOpen ? "rotate-180" : ""}`} />
              </button>

              {mobileLoginOpen && (
                <div className="pl-6 space-y-1">
                  {accountMenuItems.map((item) => (
                    <button
                      key={item.path}
                      onClick={() => {
                        setOpen(false);
                        setMobileLoginOpen(false);
                        navigate(item.path);
                      }}
                      className="block w-full py-2 text-left text-sm font-medium text-[#1b4353]/80 hover:text-primary pl-4"
                    >
                      {item.label}
                    </button>
                  ))}
                  <button
                    onClick={handleLogout}
                    className="block w-full py-2 text-left text-sm font-medium text-red-500 hover:text-red-400 pl-4"
                  >
                    Logout
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <button
                onClick={() => setMobileLoginOpen((prev) => !prev)}
                className="flex w-full items-center justify-between py-3 text-sm font-medium text-[#1b4353]/90 hover:text-primary"
              >
                <span className="flex items-center gap-1.5">
                  <LogIn size={16} /> Login
                </span>
                <ChevronDown size={16} className={`transition-transform ${mobileLoginOpen ? "rotate-180" : ""}`} />
              </button>

              {mobileLoginOpen && (
                <div className="pl-6 space-y-1">
                  {accountMenuItems.map((item) => (
                    <button
                      key={item.path}
                      onClick={() => {
                        setOpen(false);
                        setMobileLoginOpen(false);
                        navigate(item.path);
                      }}
                      className="block w-full py-2 text-left text-sm font-medium text-[#1b4353]/80 hover:text-primary pl-4"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </nav>
  );
};

export default Navbar;
