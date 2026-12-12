"use client";

import { create } from "zustand";
import {
  BRAND_STORAGE_KEY,
  brandId,
  createKit,
  defaultBrandData,
  normalizeHex,
  parseBrandData,
  type BrandData,
  type BrandFontRoleT,
  type BrandKit,
  type BrandLogo,
} from "@/lib/brand";

/**
 * Brand kit store. Kept out of the document's undo history: kits are
 * account-level assets, not design edits. Persisted to localStorage on
 * every change (validated on load).
 */
interface BrandState extends BrandData {
  activeKit: () => BrandKit;
  createKit: (name?: string) => void;
  renameKit: (id: string, name: string) => void;
  deleteKit: (id: string) => void;
  setActiveKit: (id: string) => void;
  addColor: (hex: string) => boolean;
  updateColor: (colorId: string, hex: string) => void;
  removeColor: (colorId: string) => void;
  setFont: (role: BrandFontRoleT, family: string | null) => void;
  addLogo: (logo: Omit<BrandLogo, "id">) => void;
  removeLogo: (logoId: string) => void;
  replaceAll: (data: BrandData) => void;
}

function load(): BrandData {
  if (typeof localStorage === "undefined") return defaultBrandData();
  return parseBrandData(localStorage.getItem(BRAND_STORAGE_KEY)) ?? defaultBrandData();
}

export const useBrand = create<BrandState>()((set, get) => {
  const touchKit = (fn: (k: BrandKit) => BrandKit) =>
    set((s) => ({ kits: s.kits.map((k) => (k.id === s.activeKitId ? { ...fn(k), updatedAt: new Date().toISOString() } : k)) }));

  return {
    ...load(),
    activeKit: () => {
      const s = get();
      return s.kits.find((k) => k.id === s.activeKitId) ?? s.kits[0];
    },
    createKit: (name) => {
      const kit = createKit(name ?? `Brand Kit ${get().kits.length + 1}`);
      set((s) => ({ kits: [...s.kits, kit], activeKitId: kit.id }));
    },
    renameKit: (id, name) => {
      const n = name.trim().slice(0, 80);
      if (!n) return;
      set((s) => ({ kits: s.kits.map((k) => (k.id === id ? { ...k, name: n, updatedAt: new Date().toISOString() } : k)) }));
    },
    deleteKit: (id) =>
      set((s) => {
        if (s.kits.length <= 1) return {};
        const kits = s.kits.filter((k) => k.id !== id);
        return { kits, activeKitId: s.activeKitId === id ? kits[0].id : s.activeKitId };
      }),
    setActiveKit: (id) => set((s) => (s.kits.some((k) => k.id === id) ? { activeKitId: id } : {})),
    addColor: (input) => {
      const hex = normalizeHex(input);
      if (!hex) return false;
      if (get().activeKit().colors.length >= 64) return false;
      touchKit((k) => ({ ...k, colors: [...k.colors, { id: brandId("c"), hex, name: "" }] }));
      return true;
    },
    updateColor: (colorId, input) => {
      const hex = normalizeHex(input);
      if (hex) touchKit((k) => ({ ...k, colors: k.colors.map((c) => (c.id === colorId ? { ...c, hex } : c)) }));
    },
    removeColor: (colorId) => touchKit((k) => ({ ...k, colors: k.colors.filter((c) => c.id !== colorId) })),
    setFont: (role, family) => touchKit((k) => ({ ...k, fonts: { ...k.fonts, [role]: family } })),
    addLogo: (logo) => touchKit((k) => ({ ...k, logos: [...k.logos, { ...logo, id: brandId("logo") }].slice(-24) })),
    removeLogo: (logoId) => touchKit((k) => ({ ...k, logos: k.logos.filter((l) => l.id !== logoId) })),
    replaceAll: (data) => set({ ...data }),
  };
});

if (typeof window !== "undefined") {
  useBrand.subscribe((s) => {
    const data: BrandData = { version: s.version, activeKitId: s.activeKitId, kits: s.kits };
    try {
      localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* quota exceeded: keep in memory */
    }
  });
}
