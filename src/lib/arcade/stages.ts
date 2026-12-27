import type { StopId } from "../en-garde/content";

export const STOPS: StopId[] = ["title", "arena", "about", "experience", "projects", "trophies", "contact"];

/** Where the menu window sits on a wide screen. */
export const SIDE = { about: "l", experience: "r", projects: "r", trophies: "r", contact: "l" } satisfies Partial<
  Record<StopId, "l" | "r">
>;

export type View = {
  stop: StopId;
  /** The camera has arrived: menus may open. */
  open: boolean;
  score: readonly [number, number];
  lamp: 0 | 1 | null;
  steal: string;
  shout: string;
  /** Console generation during the boot. */
  gen: 0 | 1 | 2;
};
export type Hit = { stop?: StopId; job?: number; row?: number; act?: string; tip: string };
