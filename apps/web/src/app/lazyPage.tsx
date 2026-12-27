import { lazy, type ComponentType } from "react";

const RELOAD_KEY = "chunk-reload";

// A page loaded only when it is first opened, so visitors download just what they use.
// After a new release, an old tab may ask for a file that no longer exists: reload once to pick up the new version.
export function lazyPage<M extends Record<string, unknown>>(load: () => Promise<M>, name = "default") {
  return lazy(async () => {
    try {
      const module = await load();
      sessionStorage.removeItem(RELOAD_KEY);
      return { default: module[name] as ComponentType };
    } catch (error) {
      if (!sessionStorage.getItem(RELOAD_KEY)) {
        sessionStorage.setItem(RELOAD_KEY, "1");
        window.location.reload();
        return new Promise<never>(() => {});
      }
      throw error;
    }
  });
}
