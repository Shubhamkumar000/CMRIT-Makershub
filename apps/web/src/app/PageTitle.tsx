import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const BRAND = "CMRIT MakerSpace";

// The browser tab title for each area (pages with their own data, like an event, set a more specific one).
const TITLES: Array<[RegExp, string]> = [
  [/^\/$/, "Makerspace & Incubation Centre"],
  [/^\/login/, "Log in"],
  [/^\/admin\/login/, "Admin login"],
  [/^\/admin/, "Admin"],
  [/^\/dashboard/, "My dashboard"],
  [/^\/profile|^\/complete-profile/, "My profile"],
  [/^\/book/, "Book a slot"],
  [/^\/report|^\/tickets/, "Report an issue"],
  [/^\/apply|^\/applications/, "Apply for incubation"],
  [/^\/startups\/feed/, "Startup feed"],
  [/^\/startups/, "Our startups"],
  [/^\/startup\//, "Startup dashboard"],
  [/^\/meetings/, "Meeting"],
  [/^\/resources/, "Resources"],
  [/^\/events/, "Events"],
  [/^\/msme|^\/business/, "MSME partners"],
  [/^\/invites/, "Team invites"],
  [/^\/verify-email/, "Verify your email"],
];

export function PageTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const match = TITLES.find(([pattern]) => pattern.test(pathname));
    document.title = match ? `${match[1]} · ${BRAND}` : BRAND;
  }, [pathname]);
  return null;
}
