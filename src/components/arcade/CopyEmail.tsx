"use client";

import { useCopyEmail } from "../useCopyEmail";

export function CopyEmail() {
  const [state, copy] = useCopyEmail(2200);
  return (
    <>
      <button type="button" className="btn copy" onClick={copy}>{state === "copied" ? "Copied" : state === "failed" ? "Failed" : "Copy"}</button>
      <span role="status" className="sr-only">{state === "copied" ? "Email address copied" : state === "failed" ? "Could not copy. Select the address instead." : ""}</span>
    </>
  );
}
