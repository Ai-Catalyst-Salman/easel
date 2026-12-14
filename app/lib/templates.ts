import { NO_SHADOW, PageSchema, type EditorElement, type FrameMaskKind, type Page, type ShapeElement, type TextElement } from "./schema";
import { createFrame, createPage, createShape, newId, textDefaults } from "./factory";
import { escapeText } from "./sanitize";
import { fontStack, nearestWeight } from "./fonts";
import { sanitizeElements } from "./io";

/**
 * Ten original starter templates (Batch 3). Every layout, palette, wording
 * and name here was written for this project; fictional names only. Each
 * template is authored at its own page size and built on demand, so ids are
 * fresh. Photo areas are empty frames that the user fills by dropping images.
 */

export const TEMPLATE_CATEGORIES = ["Events", "Presentations", "Social", "Posters", "Flyers", "Resumes", "Invitations"] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export interface Template {
  id: string;
  name: string;
  categories: TemplateCategory[];
  tags: string[];
  width: number;
  height: number;
  build: () => Page[];
}

// ---------------------------------------------------------------- builders

interface TextOpts {
  font?: string;
  size?: number;
  weight?: number;
  color?: string;
  align?: TextElement["align"];
  ls?: number;
  lh?: number;
  italic?: boolean;
  upper?: boolean;
  opacity?: number;
  rotation?: number;
}

const common = (x: number, y: number, width: number, height: number) => ({
  id: newId("el"),
  x,
  y,
  width,
  height,
  rotation: 0,
  opacity: 1,
  locked: false,
  lockAspect: false,
  shadow: { ...NO_SHADOW },
});

function text(s: string, x: number, y: number, w: number, o: TextOpts = {}): TextElement {
  const size = o.size ?? 32;
  const lh = o.lh ?? 1.25;
  const family = fontStack(o.font ?? "Inter");
  return {
    ...common(x, y, w, Math.round(size * lh * s.split("\n").length)),
    ...textDefaults(),
    html: escapeText(s).replace(/\n/g, "<br>"),
    fontFamily: family,
    fontSize: size,
    fontWeight: nearestWeight(family, o.weight ?? 400),
    color: o.color ?? "#111827",
    align: o.align ?? "left",
    lineHeight: lh,
    letterSpacing: o.ls ?? 0,
    italic: !!o.italic,
    uppercase: !!o.upper,
    opacity: o.opacity ?? 1,
    rotation: o.rotation ?? 0,
  };
}

/** Centred text across the page with a side margin. */
const ctext = (s: string, W: number, y: number, o: TextOpts = {}, margin = 80) => text(s, margin, y, W - margin * 2, { ...o, align: "center" });

function shape(kind: ShapeElement["shape"], x: number, y: number, w: number, h: number, props: Partial<ShapeElement> = {}): ShapeElement {
  return { ...createShape(kind, 0, 0, props), x, y, width: w, height: h, rotation: props.rotation ?? 0, opacity: props.opacity ?? 1 };
}

const rect = (x: number, y: number, w: number, h: number, fill: string, props: Partial<ShapeElement> = {}) => shape("rect", x, y, w, h, { fill, ...props });
const circle = (x: number, y: number, d: number, fill: string, props: Partial<ShapeElement> = {}) => shape("ellipse", x, y, d, d, { fill, ...props });
const outline = (x: number, y: number, w: number, h: number, stroke: string, sw: number) => rect(x, y, w, h, "transparent", { stroke, strokeWidth: sw });
const hline = (x: number, y: number, w: number, stroke: string, sw = 2) => shape("line", x, y - 8, w, 16, { stroke, strokeWidth: sw });

function frame(mask: FrameMaskKind, x: number, y: number, w: number, h: number, placeholder: string, extra: { rotation?: number; chrome?: string } = {}) {
  const f = createFrame(mask, 0, 0, { width: w, height: h, placeholder, ...(extra.chrome ? { chrome: extra.chrome } : {}) });
  return { ...f, x, y, rotation: extra.rotation ?? 0 };
}

const page = (background: string, elements: EditorElement[], title = "") => createPage({ background, elements, title });

// ---------------------------------------------------------------- 1. Luxury Event Pitch Deck

function luxuryDeck(): Page[] {
  const W = 1920;
  const ONYX = "#111014";
  const GOLD = "#c9a96e";
  const GOLD_DK = "#a8864a";
  const IVORY = "#f5efe4";
  const MUTED = "#a39e94";
  const serif = "Cormorant Garamond";
  const sans = "Montserrat";
  const kicker = (s: string, y: number, color = GOLD) => text(s, 140, y, 1000, { font: sans, size: 24, weight: 600, ls: 7, color });

  const cover = page(ONYX, [
    outline(60, 60, 1800, 960, GOLD, 2),
    frame("arch", 1180, 170, 520, 740, "#2a2730"),
    text("PRIVATE EVENT PROPOSAL", 160, 300, 900, { font: sans, size: 26, weight: 500, ls: 8, color: GOLD }),
    text("An Evening of\nQuiet Luxury", 160, 360, 960, { font: serif, size: 120, weight: 500, color: IVORY, lh: 1.05 }),
    hline(160, 650, 160, GOLD),
    text("Prepared for the Aurelia Foundation Gala · Spring 2027", 160, 690, 900, { font: sans, size: 26, color: MUTED }),
    text("LUMIÈRE EVENTS", 160, 900, 600, { font: sans, size: 22, weight: 600, ls: 6, color: GOLD }),
  ], "Cover");

  const vision = page(IVORY, [
    kicker("01 — THE VISION", 140, GOLD_DK),
    text("Candlelight, velvet\nand a slow-moving\nevening.", 140, 200, 820, { font: serif, size: 84, weight: 500, color: ONYX, lh: 1.08 }),
    text(
      "We imagine a candlelit dinner for 180 guests under a canopy of white florals, framed by live strings and a seven-course tasting menu that unfolds at an unhurried pace.",
      140,
      560,
      760,
      { font: sans, size: 28, color: "#4a4640", lh: 1.55 },
    ),
    frame("arch", 1040, 120, 380, 560, "#d9cdb8"),
    frame("rounded", 1460, 120, 320, 400, "#cbbfa8"),
    frame("circle", 1460, 560, 320, 320, "#e2d6c0"),
    text("VENUE · THE GLASSHOUSE", 1040, 710, 380, { font: sans, size: 20, weight: 500, ls: 3, color: MUTED }),
    hline(140, 940, 1640, "#d9cdb8"),
  ], "The vision");

  const steps = [
    ["Arrival", "Champagne on the terrace as the sun sets over the gardens."],
    ["Dinner", "A seven-course tasting menu paired by our sommelier."],
    ["Performance", "An intimate string quartet set in the candlelit hall."],
    ["Farewell", "Late-night desserts and a keepsake for every guest."],
  ];
  const journey = page(ONYX, [
    kicker("02 — THE GUEST JOURNEY", 130),
    text("Four moments, one story", 140, 180, 1400, { font: serif, size: 80, weight: 500, color: IVORY }),
    hline(200, 520, 1520, "#3a3630"),
    ...steps.flatMap(([title, body], i) => {
      const x = 200 + i * 480;
      return [
        circle(x, 480, 80, GOLD),
        text(`0${i + 1}`, x, 500, 80, { font: sans, size: 28, weight: 700, color: ONYX, align: "center" }),
        text(title, x, 600, 360, { font: serif, size: 46, weight: 500, color: IVORY }),
        text(body, x, 670, 360, { font: sans, size: 22, color: MUTED, lh: 1.5 }),
      ];
    }),
  ], "Guest journey");

  const tiers = [
    ["Intimate", "$48,000", "Up to 80 guests\nFour-course dinner\nFloral styling\nEvent coordination"],
    ["Signature", "$86,000", "Up to 180 guests\nSeven-course tasting menu\nLive string quartet\nFull design & styling"],
    ["Grand", "$140,000", "Up to 320 guests\nChef's table experience\nHeadline performance\nGuest concierge & transfers"],
  ];
  const investment = page(IVORY, [
    kicker("03 — INVESTMENT", 130, GOLD_DK),
    text("Packages", 140, 180, 1000, { font: serif, size: 80, weight: 500, color: ONYX }),
    ...tiers.flatMap(([name, price, items], i) => {
      const x = 140 + i * 560;
      const dark = i === 1;
      return [
        rect(x, 380, 520, 560, dark ? ONYX : "#ffffff", { cornerRadius: 8, stroke: dark ? ONYX : "#e7dfd0", strokeWidth: 2 }),
        text(name, x + 50, 430, 420, { font: serif, size: 54, weight: 500, color: dark ? IVORY : ONYX }),
        text(price, x + 50, 510, 420, { font: sans, size: 40, weight: 600, color: dark ? GOLD : GOLD_DK }),
        hline(x + 50, 600, 80, GOLD),
        text(items, x + 50, 640, 420, { font: sans, size: 24, color: dark ? "#d6d0c4" : "#4a4640", lh: 1.75 }),
      ];
    }),
  ], "Investment");

  const thanks = page(ONYX, [
    outline(60, 60, 1800, 960, GOLD, 2),
    ctext("Thank you", W, 330, { font: serif, size: 150, italic: true, color: IVORY, weight: 500 }),
    ctext("LET'S CREATE SOMETHING UNFORGETTABLE", W, 540, { font: sans, size: 24, weight: 600, ls: 8, color: GOLD }),
    ctext("hello@lumiere.events  ·  +1 (555) 014 2290  ·  lumiere.events", W, 630, { font: sans, size: 26, color: MUTED }),
  ], "Thank you");

  return [cover, vision, journey, investment, thanks];
}

// ---------------------------------------------------------------- 2. Moodboard & Decor Concept

function moodboard(): Page[] {
  const CREAM = "#f7f2ea";
  const SAGE = "#8b9a7a";
  const BLUSH = "#e9c9bc";
  const TERRA = "#b8674a";
  const INK = "#2f2a26";
  const SOFT = "#5b544d";
  const serif = "Playfair Display";
  const sans = "DM Sans";
  const kicker = (s: string, x: number, y: number) => text(s, x, y, 900, { font: sans, size: 24, weight: 700, ls: 6, color: SAGE });

  const cover = page(CREAM, [
    circle(1080, -140, 940, BLUSH, { opacity: 0.55 }),
    frame("polaroid", 1120, 170, 360, 430, "#d8cbbd", { rotation: -6, chrome: "#ffffff" }),
    frame("arch", 1520, 330, 300, 430, "#c9d1bd"),
    frame("circle", 1250, 640, 300, 300, "#e5c3b4"),
    kicker("DECOR CONCEPT · VOL. 01", 140, 300),
    text("Garden\nRomance", 140, 350, 900, { font: serif, size: 150, italic: true, color: INK, lh: 1.0 }),
    text("A moodboard for an outdoor summer wedding: soft florals, linen textures and golden-hour light.", 140, 700, 760, { font: sans, size: 28, color: SOFT, lh: 1.5 }),
  ], "Cover");

  const board = page("#ffffff", [
    text("The mood", 120, 90, 900, { font: serif, size: 72, italic: true, color: INK }),
    text("Collected references for florals, tablescape and lighting", 120, 195, 1000, { font: sans, size: 24, color: "#7a726a" }),
    frame("rounded", 120, 280, 560, 680, "#d7dccf"),
    frame("polaroid", 730, 250, 400, 470, "#ecd5cb", { rotation: 4, chrome: "#ffffff" }),
    frame("circle", 790, 760, 260, 260, "#e6dccb"),
    frame("arch", 1180, 280, 300, 440, "#c9d1bd"),
    frame("rounded", 1520, 280, 280, 440, "#e5c3b4"),
    rect(1180, 760, 620, 220, BLUSH, { cornerRadius: 16 }),
    text("airy · organic · candlelit · tactile", 1220, 830, 540, { font: serif, size: 38, italic: true, color: INK, align: "center" }),
  ], "Moodboard");

  const swatches: [string, string, string][] = [
    ["Sage", SAGE, "#8B9A7A"],
    ["Blush", BLUSH, "#E9C9BC"],
    ["Terracotta", TERRA, "#B8674A"],
    ["Linen", "#e8dcc6", "#E8DCC6"],
    ["Ink", INK, "#2F2A26"],
  ];
  const palette = page(CREAM, [
    kicker("COLOUR STORY", 120, 120),
    text("Palette & materials", 120, 170, 1200, { font: serif, size: 72, color: INK }),
    ...swatches.flatMap(([name, fill, hex], i) => {
      const x = 120 + i * 340;
      return [
        circle(x, 360, 240, fill),
        text(name, x, 630, 240, { font: sans, size: 30, weight: 700, color: INK, align: "center" }),
        text(hex, x, 678, 240, { font: sans, size: 22, color: "#7a726a", align: "center", ls: 2 }),
      ];
    }),
    hline(120, 790, 1680, "#e2d8c8"),
    text("Materials: washed linen, rattan, hand-thrown ceramics, brushed brass and beeswax candles.", 120, 830, 1680, { font: sans, size: 30, color: SOFT, lh: 1.5 }),
  ], "Palette");

  const table = page("#ffffff", [
    frame("arch", 120, 120, 620, 840, "#d7dccf"),
    kicker("TABLESCAPE & FLORALS", 840, 150),
    text("Long tables under\nthe olive trees", 840, 200, 960, { font: serif, size: 66, color: INK, lh: 1.1 }),
    text(
      "• Linen runners in sage, no tablecloths\n• Low, loose florals: garden roses, olive, chamomile\n• Mismatched amber glassware and brass candlesticks\n• Hand-lettered place cards on handmade paper",
      840,
      420,
      960,
      { font: sans, size: 30, color: SOFT, lh: 1.7 },
    ),
    frame("circle", 840, 760, 200, 200, "#e5c3b4"),
    frame("circle", 1070, 760, 200, 200, "#c9d1bd"),
    frame("circle", 1300, 760, 200, 200, "#ecd5cb"),
  ], "Tablescape");

  return [cover, board, palette, table];
}

// ---------------------------------------------------------------- 3. Corporate Event Proposal

function corporate(): Page[] {
  const NAVY = "#0b1f3a";
  const BLUE = "#2563eb";
  const SKY = "#38bdf8";
  const LIGHT = "#f1f5f9";
  const SLATE = "#475569";
  const head = "Space Grotesk";
  const sans = "Inter";
  const kicker = (s: string, y: number, color = BLUE) => text(s, 140, y, 1000, { font: sans, size: 24, weight: 700, ls: 5, color });
  const title = (s: string, y: number, color = NAVY) => text(s, 140, y, 1600, { font: head, size: 64, weight: 700, color });

  const cover = page(NAVY, [
    rect(1100, 0, 820, 1080, BLUE, { gradient: { type: "linear", angle: 135, stops: [{ offset: 0, color: BLUE }, { offset: 1, color: SKY }] } }),
    frame("laptop", 1180, 330, 660, 412, "#1e3a8a", { chrome: "#0f172a" }),
    kicker("EVENT PROPOSAL · FY2027", 300, SKY),
    text("Northwind Annual\nLeadership Summit", 140, 350, 900, { font: head, size: 88, weight: 700, color: "#ffffff", lh: 1.05 }),
    text("Two days, 400 leaders, one shared direction. A proposal for venue, programme and production.", 140, 600, 820, { font: sans, size: 28, color: "#cbd5e1", lh: 1.5 }),
    text("Prepared by Brightline Events · March 2027", 140, 900, 900, { font: sans, size: 22, color: "#94a3b8" }),
  ], "Cover");

  const goals = [
    ["Align", "Share the 2027 strategy with every regional leader and leave with clear priorities.", BLUE],
    ["Connect", "Build cross-team relationships through workshops and structured networking.", SKY],
    ["Celebrate", "Recognise the year's best work with an awards evening and dinner.", NAVY],
  ];
  const objectives = page(LIGHT, [
    kicker("01 · OBJECTIVES", 130),
    title("What success looks like", 180),
    ...goals.flatMap(([name, body, accent], i) => {
      const x = 140 + i * 560;
      return [
        rect(x, 360, 520, 520, "#ffffff", { cornerRadius: 20 }),
        rect(x + 48, 408, 72, 72, accent, { cornerRadius: 16 }),
        text(String(i + 1), x + 48, 422, 72, { font: head, size: 34, weight: 700, color: "#ffffff", align: "center" }),
        text(name, x + 48, 530, 424, { font: head, size: 42, weight: 700, color: NAVY }),
        text(body, x + 48, 600, 424, { font: sans, size: 25, color: SLATE, lh: 1.55 }),
      ];
    }),
  ], "Objectives");

  const day = (x: number, label: string, rows: [string, string][]) => [
    rect(x, 330, 780, 70, NAVY, { cornerRadius: 35 }),
    text(label, x + 40, 348, 700, { font: head, size: 30, weight: 700, color: "#ffffff" }),
    ...rows.flatMap(([time, session], i) => {
      const y = 440 + i * 120;
      return [
        text(time, x + 20, y, 180, { font: sans, size: 26, weight: 700, color: BLUE }),
        text(session, x + 220, y, 560, { font: sans, size: 28, color: NAVY }),
        hline(x + 20, y + 80, 760, "#e2e8f0"),
      ];
    }),
  ];
  const agenda = page("#ffffff", [
    kicker("02 · AGENDA", 130),
    title("Two-day programme", 180),
    ...day(140, "Day 1 · Strategy", [
      ["09:00", "Welcome & CEO keynote"],
      ["10:30", "Strategy deep-dives"],
      ["13:00", "Lunch on the terrace"],
      ["15:00", "Regional breakouts"],
    ]),
    ...day(1000, "Day 2 · Momentum", [
      ["09:00", "Innovation showcase"],
      ["11:00", "Leadership workshops"],
      ["14:00", "Panel: the next decade"],
      ["19:00", "Awards dinner"],
    ]),
  ], "Agenda");

  const lines: [string, number][] = [
    ["Venue & catering", 42],
    ["Production & AV", 24],
    ["Speakers & talent", 14],
    ["Travel & accommodation", 12],
    ["Contingency", 8],
  ];
  const budget = page(LIGHT, [
    kicker("03 · BUDGET", 130),
    title("Budget overview", 180),
    ...lines.flatMap(([label, pct], i) => {
      const y = 340 + i * 110;
      return [
        text(label, 140, y + 12, 420, { font: sans, size: 28, color: NAVY }),
        rect(600, y, Math.max(20, pct * 18), 60, i === 0 ? BLUE : SKY, { cornerRadius: 10, opacity: i === 0 ? 1 : 1 - i * 0.12 }),
        text(`${pct}%`, 600 + pct * 18 + 20, y + 8, 160, { font: head, size: 32, weight: 700, color: NAVY }),
      ];
    }),
    rect(1480, 340, 300, 520, NAVY, { cornerRadius: 20 }),
    text("Total", 1520, 400, 240, { font: sans, size: 24, color: "#94a3b8" }),
    text("$1.2M", 1520, 450, 240, { font: head, size: 76, weight: 700, color: "#ffffff" }),
    text("All-inclusive estimate, excluding taxes", 1520, 580, 230, { font: sans, size: 22, color: "#cbd5e1", lh: 1.5 }),
  ], "Budget");

  const next = page(NAVY, [
    circle(1380, 520, 760, SKY, { opacity: 0.18 }),
    circle(1560, 640, 420, BLUE, { opacity: 0.5 }),
    kicker("04 · NEXT STEPS", 130, SKY),
    text("Next steps", 140, 180, 1200, { font: head, size: 80, weight: 700, color: "#ffffff" }),
    ...["Confirm dates and the preferred venue by 15 April", "Approve programme outline and speaker shortlist", "Sign production agreement and release 30% deposit"].flatMap((s, i) => [
      circle(140, 380 + i * 130, 64, SKY),
      text(String(i + 1), 140, 393 + i * 130, 64, { font: head, size: 30, weight: 700, color: NAVY, align: "center" }),
      text(s, 240, 392 + i * 130, 1000, { font: sans, size: 32, color: "#e2e8f0" }),
    ]),
    text("Brightline Events · events@brightline.example · +1 (555) 013 7720", 140, 900, 1200, { font: sans, size: 24, color: "#94a3b8" }),
  ], "Next steps");

  return [cover, objectives, agenda, budget, next];
}

// ---------------------------------------------------------------- 4. Social post

function grandOpening(): Page[] {
  return [
    page("#fff4e6", [
      circle(520, -220, 820, "#fb923c"),
      frame("circle", 610, 120, 400, 400, "#fdba74"),
      shape("star", 70, 90, 220, 220, { fill: "#1c1917", points: 12, innerRatio: 0.82 }),
      text("20% OFF\nDAY ONE", 70, 162, 220, { font: "Poppins", size: 30, weight: 700, color: "#ffffff", align: "center", lh: 1.1 }),
      text("GRAND\nOPENING", 80, 500, 920, { font: "Bebas Neue", size: 190, color: "#1c1917", lh: 0.9 }),
      text("Saturday, 14 June · 10 AM", 84, 860, 900, { font: "Poppins", size: 38, weight: 600, color: "#c2410c" }),
      text("Bloom & Co. Florist · 24 Rose Lane", 84, 920, 900, { font: "Poppins", size: 30, color: "#57534e" }),
    ], "Post"),
  ];
}

// ---------------------------------------------------------------- 5. Story

function saveTheDateStory(): Page[] {
  const W = 1080;
  return [
    page("#1e1b4b", [
      rect(0, 0, 1080, 1920, "#1e1b4b", { gradient: { type: "linear", angle: 160, stops: [{ offset: 0, color: "#1e1b4b" }, { offset: 1, color: "#7c3aed" }] } }),
      ctext("SAVE THE DATE", W, 250, { font: "Montserrat", size: 40, weight: 600, ls: 12, color: "#ffffff" }),
      frame("arch", 240, 380, 600, 820, "#a78bfa"),
      ctext("Priya & Arjun", W, 1250, { font: "Great Vibes", size: 140, color: "#ffffff" }),
      hline(440, 1450, 200, "#ddd6fe"),
      ctext("12 · 12 · 2027", W, 1490, { font: "Montserrat", size: 64, weight: 300, ls: 10, color: "#ffffff" }),
      ctext("Udaipur, Rajasthan", W, 1600, { font: "Montserrat", size: 34, color: "#ddd6fe" }),
    ], "Story"),
  ];
}

// ---------------------------------------------------------------- 6. Poster

function jazzPoster(): Page[] {
  const W = 1414;
  return [
    page("#0e1a2b", [
      circle(207, 300, 1000, "#f2b134"),
      frame("arch", 357, 420, 700, 880, "#1f3a5f"),
      ctext("THE BLUE ROOM PRESENTS", W, 150, { font: "Raleway", size: 34, weight: 700, ls: 10, color: "#f2b134" }),
      ctext("JAZZ NIGHT", W, 1380, { font: "Abril Fatface", size: 200, color: "#f6e7c8" }),
      ctext("Friday 21 March · Doors 8 PM · Music 9 PM", W, 1660, { font: "Raleway", size: 40, weight: 600, ls: 3, color: "#f2b134" }),
      ctext("Tickets $25 · theblueroom.example", W, 1740, { font: "Raleway", size: 34, color: "#c7d2e0" }),
    ], "Poster"),
  ];
}

// ---------------------------------------------------------------- 7. Flyer

function marketFlyer(): Page[] {
  const W = 1275;
  const GREEN = "#2f5d3a";
  return [
    page("#fdf8ee", [
      rect(0, 0, 1275, 120, GREEN),
      ctext("EVERY SATURDAY · 8 AM – 1 PM", W, 38, { font: "Poppins", size: 32, weight: 600, ls: 4, color: "#ffffff" }),
      text("Harvest\nMarket", 100, 190, 1075, { font: "DM Serif Display", size: 170, color: GREEN, lh: 0.95 }),
      text("Fresh produce, local makers & live music", 100, 540, 1075, { font: "Poppins", size: 38, color: "#7a5c3a" }),
      frame("rounded", 100, 640, 520, 540, "#c8d5b9"),
      frame("circle", 660, 660, 500, 500, "#f0c987"),
      text("• 40+ local farms & bakers\n• Kids' corner & cooking demos\n• Free parking at Riverside Lot", 100, 1230, 1075, { font: "Poppins", size: 36, color: "#3d3a35", lh: 1.55 }),
      rect(0, 1520, 1275, 130, "#e9b44c"),
      ctext("Riverside Park · harvestmarket.example", W, 1562, { font: "Poppins", size: 36, weight: 700, color: "#2f2a26" }),
    ], "Flyer"),
  ];
}

// ---------------------------------------------------------------- 8. Presentation

function quarterlyReview(): Page[] {
  const DARK = "#111827";
  const VIOLET = "#6d28d9";
  const kpis = [
    ["+38%", "Revenue growth"],
    ["12.4k", "New customers"],
    ["71", "Net promoter score"],
    ["$2.1M", "Recurring revenue added"],
  ];
  const priorities = [
    ["Expand self-serve onboarding", "Cut time-to-value from 14 days to 5 with guided setup."],
    ["Launch the partner programme", "Sign 25 agency partners across three regions."],
    ["Improve gross margin", "Move hosting to reserved capacity and renegotiate support."],
  ];
  return [
    page("#ffffff", [
      rect(0, 0, 760, 1080, DARK),
      text("Q3 2027 BUSINESS REVIEW", 100, 360, 600, { font: "Inter", size: 24, weight: 700, ls: 5, color: "#a78bfa" }),
      text("Growth,\nfocus and\nwhat's next", 100, 410, 600, { font: "Poppins", size: 76, weight: 700, color: "#ffffff", lh: 1.1 }),
      text("Helio Analytics · Leadership team", 100, 860, 600, { font: "Inter", size: 24, color: "#9ca3af" }),
      frame("rounded", 860, 120, 940, 840, "#ddd6fe"),
    ], "Title"),
    page("#ffffff", [
      text("Highlights", 120, 110, 1200, { font: "Poppins", size: 64, weight: 700, color: DARK }),
      text("Third quarter at a glance", 120, 200, 1200, { font: "Inter", size: 28, color: "#6b7280" }),
      ...kpis.flatMap(([v, label], i) => {
        const x = 120 + i * 430;
        return [
          rect(x, 330, 400, 300, "#f5f3ff", { cornerRadius: 24 }),
          text(v, x + 40, 380, 340, { font: "Poppins", size: 80, weight: 700, color: VIOLET }),
          text(label, x + 40, 530, 340, { font: "Inter", size: 26, color: "#4b5563" }),
        ];
      }),
      text("Key takeaway: retention-led growth outpaced acquisition for the second quarter in a row.", 120, 720, 1680, { font: "Inter", size: 32, color: "#374151", lh: 1.5 }),
    ], "Highlights"),
    page("#f9fafb", [
      text("Q4 priorities", 120, 110, 1200, { font: "Poppins", size: 64, weight: 700, color: DARK }),
      ...priorities.flatMap(([t, body], i) => {
        const y = 300 + i * 210;
        return [
          circle(120, y, 96, i === 0 ? VIOLET : "#a78bfa"),
          text(String(i + 1), 120, y + 22, 96, { font: "Poppins", size: 40, weight: 700, color: "#ffffff", align: "center" }),
          text(t, 260, y + 4, 1400, { font: "Poppins", size: 40, weight: 600, color: DARK }),
          text(body, 260, y + 64, 1400, { font: "Inter", size: 28, color: "#4b5563" }),
        ];
      }),
    ], "Priorities"),
  ];
}

// ---------------------------------------------------------------- 9. Resume

function resume(): Page[] {
  const SIDE = "#1f2937";
  const AMBER = "#d97706";
  const section = (s: string, x: number, y: number, color: string) => text(s, x, y, 600, { font: "Poppins", size: 24, weight: 700, ls: 4, color });
  const jobs = [
    ["Senior Event Producer · Lumière Events", "2021 – Present · Lisbon", "Lead producer for 30+ events a year; cut vendor costs by 18% while raising guest satisfaction to 4.8/5."],
    ["Event Manager · Northwind Group", "2018 – 2021 · Madrid", "Ran the annual leadership summit (400 guests) and a 12-city roadshow from brief to wrap."],
    ["Events Coordinator · Casa Verde Hotels", "2016 – 2018 · Porto", "Coordinated weddings and corporate retreats, managing timelines, suppliers and on-site teams."],
  ];
  return [
    page("#ffffff", [
      rect(0, 0, 430, 1754, SIDE),
      frame("circle", 95, 110, 240, 240, "#4b5563"),
      section("CONTACT", 60, 420, "#fbbf24"),
      text("maya@example.com\n+1 (555) 017 3344\nLisbon, Portugal\nmayafernandes.example", 60, 470, 330, { font: "Inter", size: 22, color: "#e5e7eb", lh: 1.7 }),
      section("SKILLS", 60, 720, "#fbbf24"),
      text("Event production\nVendor negotiation\nBudget management\nStage & AV design\nTeam leadership\nSpanish · Portuguese", 60, 770, 330, { font: "Inter", size: 22, color: "#e5e7eb", lh: 1.8 }),
      section("EDUCATION", 60, 1110, "#fbbf24"),
      text("BA Hospitality Management\nUniversity of Lisbon, 2016", 60, 1160, 330, { font: "Inter", size: 22, color: "#e5e7eb", lh: 1.6 }),
      text("Maya\nFernandes", 500, 120, 680, { font: "Poppins", size: 68, weight: 700, color: "#111827", lh: 1.05 }),
      text("Senior Event Producer", 500, 290, 680, { font: "Poppins", size: 32, weight: 500, color: AMBER }),
      section("PROFILE", 500, 410, "#111827"),
      text(
        "Event producer with nine years of experience delivering conferences, product launches and luxury weddings for up to 2,000 guests across Europe.",
        500,
        460,
        680,
        { font: "Inter", size: 24, color: "#374151", lh: 1.6 },
      ),
      hline(500, 650, 680, "#e5e7eb"),
      section("EXPERIENCE", 500, 690, "#111827"),
      ...jobs.flatMap(([t, meta, body], i) => {
        const y = 750 + i * 250;
        return [
          text(t, 500, y, 680, { font: "Poppins", size: 27, weight: 600, color: "#111827" }),
          text(meta, 500, y + 44, 680, { font: "Inter", size: 21, weight: 600, color: AMBER }),
          text(body, 500, y + 86, 680, { font: "Inter", size: 22, color: "#4b5563", lh: 1.55 }),
        ];
      }),
    ], "Resume"),
  ];
}

// ---------------------------------------------------------------- 10. Invitation

function weddingInvite(): Page[] {
  const W = 1050;
  const GOLD = "#b89b72";
  const BROWN = "#6b5a45";
  return [
    page("#fbf7f1", [
      outline(50, 50, 950, 1400, GOLD, 3),
      outline(70, 70, 910, 1360, GOLD, 1),
      frame("arch", 325, 150, 400, 520, "#e7d8c3"),
      ctext("Together with their families", W, 730, { font: "Cormorant Garamond", size: 40, italic: true, color: BROWN }),
      ctext("Elena & Marco", W, 790, { font: "Great Vibes", size: 130, color: "#3f3428" }),
      ctext("request the pleasure of your company\nat the celebration of their marriage", W, 985, { font: "Cormorant Garamond", size: 36, color: BROWN, lh: 1.4 }),
      ctext("SATURDAY · 18 SEPTEMBER 2027 · 4 PM", W, 1135, { font: "Montserrat", size: 24, weight: 600, ls: 4, color: "#3f3428" }),
      ctext("Villa Rosa · Lake Como, Italy", W, 1195, { font: "Cormorant Garamond", size: 38, italic: true, color: BROWN }),
      ctext("RECEPTION TO FOLLOW", W, 1300, { font: "Montserrat", size: 22, weight: 500, ls: 6, color: GOLD }),
    ], "Invitation"),
  ];
}

// ---------------------------------------------------------------- catalogue

export const TEMPLATES: Template[] = [
  { id: "luxury-event-pitch", name: "Luxury Event Pitch Deck", categories: ["Events", "Presentations"], tags: ["event", "gala", "luxury", "pitch", "proposal", "deck", "gold"], width: 1920, height: 1080, build: luxuryDeck },
  { id: "moodboard-decor", name: "Moodboard & Decor Concept", categories: ["Events", "Presentations"], tags: ["event", "wedding", "decor", "moodboard", "palette", "florals"], width: 1920, height: 1080, build: moodboard },
  { id: "corporate-event-proposal", name: "Corporate Event Proposal", categories: ["Events", "Presentations"], tags: ["event", "corporate", "summit", "agenda", "budget", "proposal"], width: 1920, height: 1080, build: corporate },
  { id: "grand-opening-post", name: "Grand Opening Social Post", categories: ["Social"], tags: ["instagram", "square", "shop", "launch", "sale"], width: 1080, height: 1080, build: grandOpening },
  { id: "save-the-date-story", name: "Save the Date Story", categories: ["Social", "Events"], tags: ["story", "wedding", "date", "vertical"], width: 1080, height: 1920, build: saveTheDateStory },
  { id: "jazz-night-poster", name: "Jazz Night Poster", categories: ["Posters", "Events"], tags: ["music", "concert", "gig", "night"], width: 1414, height: 2000, build: jazzPoster },
  { id: "harvest-market-flyer", name: "Harvest Market Flyer", categories: ["Flyers"], tags: ["market", "food", "community", "weekend"], width: 1275, height: 1650, build: marketFlyer },
  { id: "quarterly-review", name: "Quarterly Business Review", categories: ["Presentations"], tags: ["business", "kpi", "report", "deck"], width: 1920, height: 1080, build: quarterlyReview },
  { id: "event-producer-resume", name: "Modern Resume", categories: ["Resumes"], tags: ["cv", "resume", "job", "profile"], width: 1240, height: 1754, build: resume },
  { id: "wedding-invitation", name: "Classic Wedding Invitation", categories: ["Invitations", "Events"], tags: ["wedding", "invite", "elegant", "card"], width: 1050, height: 1500, build: weddingInvite },
];

export function searchTemplates(query: string, category: TemplateCategory | "All" = "All"): Template[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return TEMPLATES.filter((t) => {
    if (category !== "All" && !t.categories.includes(category)) return false;
    const hay = `${t.name} ${t.categories.join(" ")} ${t.tags.join(" ")}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

// ---------------------------------------------------------------- applying

/** Uniformly scale (and centre) a page authored at `from` onto a `to` page. */
export function scalePage(p: Page, from: { width: number; height: number }, to: { width: number; height: number }): Page {
  const s = Math.min(to.width / from.width, to.height / from.height);
  const ox = (to.width - from.width * s) / 2;
  const oy = (to.height - from.height * s) / 2;
  if (Math.abs(s - 1) < 1e-9 && Math.abs(ox) < 1e-9 && Math.abs(oy) < 1e-9) return p;
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    ...p,
    elements: p.elements.map((e): EditorElement => {
      const geo = { x: r(e.x * s + ox), y: r(e.y * s + oy), width: Math.max(1, r(e.width * s)), height: Math.max(1, r(e.height * s)) };
      switch (e.type) {
        case "text":
          return { ...e, ...geo, fontSize: Math.max(1, r(e.fontSize * s)), letterSpacing: r(e.letterSpacing * s) };
        case "shape":
          return { ...e, ...geo, strokeWidth: r(e.strokeWidth * s), cornerRadius: r(e.cornerRadius * s) };
        case "image":
          return { ...e, ...geo, cornerRadius: r(e.cornerRadius * s), borderWidth: r(e.borderWidth * s) };
        case "path":
          return { ...e, ...geo, strokeWidth: Math.max(0.5, r(e.strokeWidth * s)) };
        default:
          return { ...e, ...geo };
      }
    }),
  };
}

/**
 * Build a template's pages ready for the document: scaled to the target
 * size, validated with zod (defaults filled) and DOMPurify-sanitized.
 */
export function materializeTemplate(t: Template, target: { width: number; height: number }): Page[] {
  return t.build().map((p) => {
    const parsed = PageSchema.parse(scalePage(p, t, target));
    return { ...parsed, elements: sanitizeElements(parsed.elements) };
  });
}
