import * as z from "zod";
import { nanoid } from "nanoid";

/**
 * Brand kits are user-level data (not part of a design), persisted locally
 * for now. The envelope is versioned and every kit carries `updatedAt`, so
 * Batch 5 can sync kits through Google Drive with a last-writer-wins merge
 * per kit (`mergeBrandKits`).
 */

export const BRAND_STORAGE_KEY = "easel:brand:v1";
export const BRAND_VERSION = 1 as const;
export const MAX_LOGO_BYTES = 1_500_000;

const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

export const BrandColorSchema = z.object({ id: z.string().min(1), hex, name: z.string().max(60).default("") });

export const BrandLogoSchema = z.object({
  id: z.string().min(1),
  name: z.string().max(120),
  /** data:image/... URL; SVG logos are DOMPurify-sanitized before encoding. */
  src: z.string().regex(/^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/i).max(MAX_LOGO_BYTES * 1.4),
  width: z.number().min(1),
  height: z.number().min(1),
});

export const BrandFontRole = z.enum(["heading", "subheading", "body"]);

export const BrandKitSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  updatedAt: z.string(),
  colors: z.array(BrandColorSchema).max(64).default([]),
  fonts: z
    .object({ heading: z.string().nullable().default(null), subheading: z.string().nullable().default(null), body: z.string().nullable().default(null) })
    .default({ heading: null, subheading: null, body: null }),
  logos: z.array(BrandLogoSchema).max(24).default([]),
});

export const BrandStateSchema = z.object({
  version: z.literal(BRAND_VERSION),
  activeKitId: z.string(),
  kits: z.array(BrandKitSchema).min(1),
});

export type BrandColor = z.infer<typeof BrandColorSchema>;
export type BrandLogo = z.infer<typeof BrandLogoSchema>;
export type BrandKit = z.infer<typeof BrandKitSchema>;
export type BrandFontRoleT = z.infer<typeof BrandFontRole>;
export type BrandData = z.infer<typeof BrandStateSchema>;

export const brandId = (p: string) => `${p}_${nanoid(8)}`;

export function createKit(name = "Brand Kit"): BrandKit {
  return {
    id: brandId("kit"),
    name,
    updatedAt: new Date().toISOString(),
    colors: ["#111827", "#7c3aed", "#f59e0b"].map((h) => ({ id: brandId("c"), hex: h, name: "" })),
    fonts: { heading: null, subheading: null, body: null },
    logos: [],
  };
}

export function defaultBrandData(): BrandData {
  const kit = createKit();
  return { version: BRAND_VERSION, activeKitId: kit.id, kits: [kit] };
}

/** Parse stored or imported brand data; invalid input yields null. */
export function parseBrandData(json: string | null): BrandData | null {
  if (!json) return null;
  try {
    const r = BrandStateSchema.safeParse(JSON.parse(json));
    if (!r.success) return null;
    const d = r.data;
    return d.kits.some((k) => k.id === d.activeKitId) ? d : { ...d, activeKitId: d.kits[0].id };
  } catch {
    return null;
  }
}

/** Per-kit last-writer-wins merge (for Drive sync). Kits only on one side are kept. */
export function mergeBrandKits(local: BrandKit[], remote: BrandKit[]): BrandKit[] {
  const out = new Map(local.map((k) => [k.id, k]));
  for (const r of remote) {
    const l = out.get(r.id);
    if (!l || Date.parse(r.updatedAt) > Date.parse(l.updatedAt)) out.set(r.id, r);
  }
  return [...out.values()];
}

export function normalizeHex(input: string): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return `#${h.toLowerCase()}`;
}
