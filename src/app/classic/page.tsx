import type { Metadata } from "next";
import EnGarde from "@/components/en-garde/EnGarde";

export const metadata: Metadata = {
  title: "The 2D original",
  description: "The first version of this portfolio: the same bout, drawn in flat pixels.",
  alternates: { canonical: "/classic" },
};

export default function Classic() {
  return <EnGarde />;
}
