import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";
const subscribe = (f: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
};

/** The visitor's OS setting, live. False on the server. */
export const useReducedMotion = () => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
