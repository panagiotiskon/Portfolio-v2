// What the page and the engine have to agree on. No three.js in here: the page needs it before the engine has loaded.
import type { StopId } from "../en-garde/content";

/** The stages in the order they are fought. Both sides pass indices into this list. */
export const STOPS: StopId[] = ["title", "arena", "about", "experience", "projects", "trophies", "contact"];

/** Where a stage's menu window sits on a wide screen; the camera leaves that side free. */
export const SIDE = { about: "l", experience: "r", projects: "r", trophies: "r", contact: "l" } satisfies Partial<Record<StopId, "l" | "r">>;
