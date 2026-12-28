import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const STORAGE_KEY = "scroll-positions";
const RETRY_MS = 2000;

const readPositions = (): Record<string, number> => {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
};

// The page's scroll position across navigation:
// - going Back/Forward returns to where the visitor left that page;
// - a link to a section (/#events) scrolls to that section once it has rendered;
// - any other new page opens at the top.
export function ScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef<Record<string, number>>(readPositions());
  // A freshly loaded page always has the history key "default", so the address is part of the key: otherwise one
  // page's position would be restored on another after a reload.
  const positionKey = `${location.key}|${location.pathname}${location.search}`;
  const currentKey = useRef(positionKey);

  useEffect(() => {
    window.history.scrollRestoration = "manual";
    let frame = 0;
    const save = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        positions.current[currentKey.current] = window.scrollY;
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(positions.current));
      });
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", save);
    };
  }, []);

  useLayoutEffect(() => {
    const key = positionKey;
    currentKey.current = key;
    const started = performance.now();
    let frame = 0;
    const jump = (top: number) => window.scrollTo({ top, behavior: "instant" });

    if (navigationType === "POP" && positions.current[key] !== undefined) {
      // Wait until the page is tall enough (its data may still be loading), then restore.
      const target = positions.current[key]!;
      const restore = () => {
        const reachable = document.documentElement.scrollHeight - window.innerHeight >= target;
        if (reachable || performance.now() - started > RETRY_MS) jump(target);
        else frame = requestAnimationFrame(restore);
      };
      restore();
    } else if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      const toSection = () => {
        const element = document.getElementById(id);
        if (element) element.scrollIntoView({ behavior: "smooth", block: "start" });
        else if (performance.now() - started < RETRY_MS) frame = requestAnimationFrame(toSection);
      };
      toSection();
    } else {
      jump(0);
    }
    return () => cancelAnimationFrame(frame);
  }, [positionKey, location.hash, navigationType]);

  return null;
}
