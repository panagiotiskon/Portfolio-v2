import type { LogoName } from "./logos";

export const LINKS = {
  github: "https://github.com/panagiotiskon",
  linkedin: "https://www.linkedin.com/in/panagiotis-kontoeidis/",
  fencingRef: "https://fencingref.xyz/",
  email: "panos.kontoeidis@gmail.com",
  resume: null as string | null,
};

export const VICTORY_PITCH = "You made it this far. If you're building something, or just want to chat, I'd like to hear about it.";

/** "A · B" too long for its line breaks after the dot, never before it. */
export const keepDot = (s: string) => s.replaceAll(" · ", "\u00a0· ");

/**
 * Fact line on the manual cover and the /classic title card: role, employer and stack.
 * Two parts, so a phone puts them on separate lines instead of breaking mid-phrase.
 */
export const TITLE_ROLE = ["Software Engineer at Kotsovolos (PPC Group)", "React · Java/Spring Boot"] as const;

/** Button at the top left of /classic that leads back to the 3D game. Narrow bars show "3D". */
export const TO_3D = "BACK TO 3D";

export const RN =["", "START","ABOUT", "EXPERIENCE", "PROJECTS", "TROPHIES", "CONTACT"];
export const RF = ["", "TITLE SCREEN", "CHARACTER SELECT", "CAREER PATH", "TOURNAMENT", "TROPHY ROOM", "FINAL ROUND"];
export const RS = ["", "TTL", "ABT", "EXP", "PRJ", "TRO", "CON"];

export type Run = { t: string; g: boolean };
export type Bio = { tag: string; paras: Run[][] };

const parseRuns = (s: string): Run[] =>
  s
    .split(/(\[\[.*?\]\])/)
    .filter(Boolean)
    .map((t) => (t.startsWith("[[") ? { t: t.slice(2, -2), g: true } : { t, g: false }));

export const BIO: Bio = {
  tag: "THE DEVELOPER WHO FENCES",
  paras: [
    "With a Computer Science BSc from the University of Athens, I build web applications across the full stack. I've also enjoyed competing in hackathons and science contests since high school.",
    "Off the keyboard: 18 years in sabre fencing, 10 of them at a professional level. I've represented Greece at the 2026 [[Mediterranean Games]], the 2023 [[European Games]], and European and World Championships, and I'm a certified [[International Fencing Referee]].",
  ].map(parseRuns),
};

export const PROFILE = [
  ["NAME", "Panagiotis Kontoeidis"],
  ["CLASS", "Developer"],
  ["WEAPON", "Sabre"],
  ["ORIGIN", "University of Athens"],
] as const;

export const STATS: [string, number][] = [
  ["FRONTEND", 9],
  ["BACKEND", 8],
  ["CREATIVITY", 9],
  ["CURIOSITY", 10],
  ["ADAPTABILITY", 8],
  ["TEAMWORK", 10],
];

export type IconName =
  | "blade" | "armor" | "shield" | "scroll" | "trophy" | "star" | "medal" | "globe" | "cards"
  | "diploma" | "badge" | "badgeG" | "orb" | "orbG" | "bug" | "lock" | "term" | "inbox" | "mail";

/** The stack in the 3D game and its manual: by group, strongest first. */
export const STACK: [string, string[]][] = [
  ["Frontend", ["React", "Redux-Observables", "JavaScript", "Material UI", "Tailwind"]],
  ["Backend", ["Java + Spring Boot", "Node.js", "REST APIs", "Microservices"]],
];
/** The same thing as single items, for the shelves on /classic. */
export const EQUIPPED: [string, IconName][] = [
  ["React", "armor"],
  ["Redux-Observables", "armor"],
  ["REST APIs", "armor"],
  ["Java + Spring Boot", "blade"],
  ["MySQL", "shield"],
];
export const BACKPACK: [string, IconName][] = [
  ["JavaScript", "blade"],
  ["Spring AI", "armor"],
  ["Tailwind", "armor"],
  ["Node.js", "scroll"],
  ["Microservices", "scroll"],
];

export type Experience = {
  tier: string;
  dates: string;
  role: string;
  company: string;
  brand: string;
  accent: string;
  logo?: LogoName;
  current?: boolean;
  bullets: string[];
};

export const EXP: Experience[] = [
  {
    tier: "CURRENT BOUT",
    dates: "Dec 2024 – Present",
    role: "Software Engineer · ReactJS & RxJS",
    company: "Kotsovolos · PPC Group",
    brand: "#b0122c",
    accent: "#ff6b7f",
    logo: "kotsovolos",
    current: true,
    bullets: [
      "Build and optimize the Kotsovolos website and the KRetail B2B/B2C app for in-store sales agents (ReactJS, RxJS).",
      "Analyze & implement new features focused on performance, scalability and UX.",
      "Work in an agile cross-functional team, keeping frontend and backend tightly integrated.",
    ],
  },
  {
    tier: "PREVIOUS ROUND",
    dates: "Feb 2024 – Aug 2024",
    role: "Software Engineer Intern · Backend",
    company: "Logicea",
    brand: "#7b3fe4",
    accent: "#b39bff",
    logo: "logicea",
    bullets: [
      "Built RESTful APIs with Spring Boot and MySQL.",
      "Integrated and tested third-party APIs, e.g. Stripe.",
      "Worked in a large Agile team on backend development and deployment.",
    ],
  },
];

export type ProjectArt = "parcels" | "cards" | "network";

export type Project = {
  title: string;
  tag: string;
  tagline: string;
  desc: string;
  note?: string;
  chips: string[];
  /** Strip colour, and the text colour on it. */
  brand: string;
  onBrand: string;
  /** Readable tint of the brand on the dark panel: title, chips, art frame. */
  accent: string;
  art: ProjectArt;
  artLabel: [string, string];
  src?: string;
  live?: string;
  logo?: LogoName;
};

export const PROJECTS: Project[] = [
  {
    title: "myField",
    tag: "SATELLITE SCREENING",
    tagline: "Satellite screening for wildfire plot clearing",
    desc: "Greek landowners must declare each spring that they've cleared dry brush from their plots. myField helps Civil Protection decide which plots to inspect first with Sentinel-2 imagery.",
    note: "Built for the GenAI Summit Hackathon.",
    chips: ["Next.js", "MapLibre GL", "Sentinel-2", "Turf.js"],
    brand: "#b8430f",
    onBrand: "#ffffff",
    accent: "#ff9a4d",
    art: "parcels",
    artLabel: ["NDVI SCAN", "1 PLOT FLAGGED"],
    src: "https://github.com/panagiotiskon/myField-GenAISummitHackathon",
    live: "https://myfield-vert.vercel.app/",
    logo: "myfield",
  },
  {
    title: "FencingRef",
    tag: "★ FEATURED BOUT",
    tagline: "AI fencing referee assistant",
    desc: "Ask a question; every answer cites the rules it stands on.",
    note: "Delivered for the fencing community.",
    chips: ["Spring AI", "React", "Tailwind"],
    brand: "#ffc94a",
    onBrand: "#0b0a17",
    accent: "#ffc94a",
    art: "cards",
    artLabel: ["CARDS", "MEET TERMINAL"],
    live: LINKS.fencingRef,
    logo: "fencingref",
  },
  {
    title: "ConnectIn",
    tag: "FULL STACK",
    tagline: "A professional network, LinkedIn-style",
    desc: "Profiles, connections, job listings and private messaging, with personalised recommendations from Matrix Factorization.",
    note: "With a recommendation engine built in Spring Boot and MySQL, pre AI era.",
    chips: ["Spring Boot", "React", "MySQL"],
    brand: "#2c6e7d",
    onBrand: "#ffffff",
    accent: "#6fd3e0",
    art: "network",
    artLabel: ["WHO TO", "KNOW NEXT"],
    src: "https://github.com/panagiotiskon/ConnectIn-V2",
    live: "https://connectinapp.xyz",
    logo: "connectin",
  },
];

export type MilestoneKind = "fence" | "code" | "life" | "both";
export type Milestone = { when: string; kind: MilestoneKind; icon: IconName; title: string; note: string };

/**
 * One continuous run, oldest first. `when` is a year where it's known, otherwise an honest era
 * label: swap those for real years when you have them. Keep `note` short (about 50 chars):
 * on desktop each label is only two timeline columns wide.
 */
export const TIMELINE: Milestone[] = [
  { when: "2008", kind: "fence", icon: "blade", title: "First sabre", note: "Starts sabre fencing. 18 years on, still at it." },
  { when: "School years", kind: "life", icon: "medal", title: "5th Experimental Physics Olympiad", note: "Plus contests in programming, astrophysics and business." },
  { when: "2016", kind: "fence", icon: "armor", title: "Goes professional", note: "First of ten seasons at the top level of sabre." },
  { when: "Pro career", kind: "fence", icon: "trophy", title: "5× Panhellenic Champion", note: "Greek sabre titles, and a top-64 world ranking." },
  { when: "Uni years", kind: "code", icon: "diploma", title: "B.Sc. Computer Science", note: "University of Athens, with hackathons on the side." },
  { when: "2023", kind: "fence", icon: "globe", title: "European Games & Worlds", note: "Represents Greece at both senior events." },
  { when: "Feb 2024", kind: "code", icon: "term", title: "Backend intern, Logicea", note: "Builds REST APIs with Spring Boot and MySQL." },
  { when: "Dec 2024", kind: "code", icon: "term", title: "Software Engineer, Kotsovolos", note: "React and Node.js for web and in-store retail apps." },
  { when: "Ongoing", kind: "fence", icon: "cards", title: "International Referee", note: "Certified to officiate high-level tournaments." },
  { when: "Live", kind: "both", icon: "badgeG", title: "FencingRef ships", note: "An AI referee assistant. Where the two worlds meet." },
  { when: "2026", kind: "fence", icon: "star", title: "Mediterranean Games", note: "Represents Greece in Taranto." },
];

// ---------------------------------------------------------------- the 3D game and its manual
export type StopId = "title" | "arena" | "about" | "experience" | "projects" | "trophies" | "contact";

export const GAME = {
  sign: "WORLD FINAL 1999",
  toManual: "Read the manual",
  /** How the whole thing works, said once, in the arena. The first word follows the device. */
  how: { mouse: "Scroll", touch: "Swipe up", start: "to start", fight: "to fight", or: "Or press anything to jump in." },
  /** Label of each stage, and the thing in the hall you press to get there. */
  stops: {
    title: { name: "Title", thing: "Title screen" },
    arena: { name: "Arena", thing: "The arena" },
    about: { name: "About", thing: "Player 1" },
    experience: { name: "Experience", thing: "Ad boards" },
    projects: { name: "Projects", thing: "Big screen" },
    trophies: { name: "Trophies", thing: "Trophy table" },
    contact: { name: "Contact", thing: "Podium" },
  } satisfies Record<StopId, { name: string; thing: string }>,
  /** Voxel shouts. Capitals only: they are drawn from the 8x8 face. */
  shout: { go: "ALLEZ!", touch: "TOUCH!", steal: "CHEAP SHOT!", ko: "K.O.!", back: "REWIND" },
  /** The Bug scores while you read. A stage without a line shows only the shout. */
  steals: {
    experience: "A regression. It passed code review.",
    projects: "Somebody deployed on a Friday.",
    trophies: "An edge case. There is always one.",
  } as Partial<Record<StopId, string>>,
  about: { select: "Player 1" },
  trophies: { title: "Trophy table" },
  contact: { title: "Continue?", zero: "Zero. Nothing happens. The email address is still here." },
  placards: [
    { t: "LGTM", x: -5.2, side: -1 }, { t: "GEIA MAMA", x: -2.6, side: -1 }, { t: "SHIP IT", x: -7.6, side: -1 },
    { t: "IT'S A FEATURE", x: 2.9, side: 1 }, { t: "BUG #1 FAN", x: 4.4, side: 1 }, { t: "WONTFIX", x: 6.8, side: 1 },
  ],
  poke: "Things in the hall react when you press them. The duck too.",
};

export const MANUAL = {
  cover: "Instruction manual",
  warning: {
    title: "Before you play",
    body: "This game contains flashing lights, puns and one (1) software engineer. Sound is off until you ask for it. In real life he fences with his mask on and referees people who don't.",
  },
  story: "The story",
  controls: {
    title: "Controls",
    rows: [["Scroll or swipe", "Fight. Slow hand, slow motion"], ["Scroll back", "Rewind the fight"], ["Arrow keys", "Next and previous screen"], ["1 to 5", "Jump to a stage"], ["Click or tap", "Press things in the hall"], ["M", "Sound on and off"]] as [string, string][],
  },
  equipped: "Equipped",
  career: "Career mode",
  stages: "Bonus stages",
  records: "Hall of records",
  support: "Customer support",
  classic: "Play the 2D original",
  again: "Back to the arena",
  still: "Podium of the 1999 final: Panagiotis first with the cup, the Bug second, a rubber duck third.",
};
