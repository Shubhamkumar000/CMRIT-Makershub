import "@testing-library/jest-dom";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// Newer Node versions define their own global localStorage/sessionStorage (empty without a backing
// file), which hide jsdom's browser implementations. Point the globals at jsdom's real Storage.
const { jsdom } = globalThis as unknown as { jsdom: { window: Window } };
for (const key of ["localStorage", "sessionStorage"] as const) {
  Object.defineProperty(globalThis, key, { value: jsdom.window[key], configurable: true, writable: true });
}
