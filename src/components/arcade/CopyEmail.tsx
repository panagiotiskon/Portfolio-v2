"use client";

import { useEffect, useState } from "react";
import { LINKS } from "@/lib/en-garde/content";

export function CopyEmail() {
  const [s, set] = useState<"idle" | "ok" | "no">("idle");
  useEffect(() => {
    if (s === "idle") return;
    const id = setTimeout(() => set("idle"), 2200);
    return () => clearTimeout(id);
  }, [s]);
  const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(LINKS.email).then(() => set("ok"), () => set("no")) : set("no"));
  return (
    <>
      <button type="button" className="btn copy" onClick={copy}>{s === "ok" ? "Copied" : s === "no" ? "Failed" : "Copy"}</button>
      <span role="status" className="sr-only">{s === "ok" ? "Email address copied" : s === "no" ? "Could not copy. Select the address instead." : ""}</span>
    </>
  );
}
