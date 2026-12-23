import type { Metadata } from "next";
import EnGarde from "@/components/en-garde/EnGarde";

export const metadata: Metadata = {
  title: "The 8-bit original",
  alternates: { canonical: "/" },
  robots: { index: false, follow: true },
};

/** The first version of the site, kept playable. */
export default function Classic() {
  return <EnGarde />;
}
