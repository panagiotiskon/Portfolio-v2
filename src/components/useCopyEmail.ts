import { useEffect, useState } from "react";
import { LINKS } from "@/lib/en-garde/content";

export type CopyState = "idle" | "copied" | "failed";

/** Copies the email address and says how it went, for `ms`. */
export function useCopyEmail(ms: number): [CopyState, () => void] {
  const [state, setState] = useState<CopyState>("idle");
  useEffect(() => {
    if (state === "idle") return;
    const id = setTimeout(() => setState("idle"), ms);
    return () => clearTimeout(id);
  }, [state, ms]);

  const copy = () => {
    if (!navigator.clipboard) return setState("failed");
    navigator.clipboard.writeText(LINKS.email).then(
      () => setState("copied"),
      () => setState("failed"),
    );
  };
  return [state, copy];
}
