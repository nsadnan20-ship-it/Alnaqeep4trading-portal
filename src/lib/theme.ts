import { useQuery } from "@tanstack/react-query";
import { settingsQuery } from "@/lib/settings/use-settings";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export type ThemeVars = Partial<Record<
  | "primary" | "primary-foreground"
  | "secondary" | "secondary-foreground"
  | "accent" | "accent-foreground"
  | "background" | "foreground"
  | "card" | "card-foreground"
  | "muted" | "muted-foreground"
  | "border" | "input" | "ring"
  | "brand" | "brand-foreground" | "gold"
  | "sidebar" | "sidebar-primary" | "sidebar-accent",
  string
>> & { "gradient-hero"?: string; "gradient-gold"?: string };

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  swatch: string[];
  vars: ThemeVars;
}

/** Palette presets. `current` = ship default (no overrides). */
export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "current",
    name: "الألوان الحالية",
    description: "الإبقاء على التصميم والألوان الحالية كما هي.",
    swatch: ["#1f4c3a", "#2f6f52", "#c9a227", "#f7f3e8"],
    vars: {},
  },
  {
    id: "brand",
    name: "ألوان شعار العامري",
    description: "الهوية الرسمية المستخرجة من الشعار: تركوازي + ذهبي القمح.",
    swatch: ["#0e8fa3", "#12aebf", "#d4a12a", "#f6fbfc"],
    vars: {
      primary: "#0e8fa3",
      "primary-foreground": "#ffffff",
      secondary: "#e2f2f5",
      "secondary-foreground": "#0b6d78",
      accent: "#f6e7c3",
      "accent-foreground": "#6b4e10",
      background: "#f7fbfc",
      foreground: "#123039",
      card: "#ffffff",
      "card-foreground": "#123039",
      muted: "#eaf3f5",
      "muted-foreground": "#4d6b73",
      border: "#d8e7ea",
      input: "#e4eff1",
      ring: "#12aebf",
      brand: "#0e8fa3",
      "brand-foreground": "#ffffff",
      gold: "#d4a12a",
      sidebar: "#f2f9fa",
      "sidebar-primary": "#0e8fa3",
      "sidebar-accent": "#e2f2f5",
      "gradient-hero": "linear-gradient(135deg, #0b6d7d 0%, #0e8fa3 55%, #16b3c4 100%)",
      "gradient-gold": "linear-gradient(135deg, #e8c463 0%, #d4a12a 100%)",
    },
  },
  {
    id: "formal",
    name: "النمط الرسمي",
    description: "كحلي هادئ ورمادي فاتح — مظهر مؤسسي رصين.",
    swatch: ["#12305c", "#25507f", "#c8a04a", "#f5f7fa"],
    vars: {
      primary: "#12305c",
      "primary-foreground": "#ffffff",
      secondary: "#e8edf4",
      "secondary-foreground": "#12305c",
      accent: "#f0e6cd",
      "accent-foreground": "#5d4813",
      background: "#f6f8fb",
      foreground: "#16202e",
      card: "#ffffff",
      "card-foreground": "#16202e",
      muted: "#eef1f6",
      "muted-foreground": "#5b6779",
      border: "#dde3ec",
      input: "#e7ecf3",
      ring: "#25507f",
      brand: "#12305c",
      "brand-foreground": "#ffffff",
      gold: "#c8a04a",
      sidebar: "#f2f5fa",
      "sidebar-primary": "#12305c",
      "sidebar-accent": "#e8edf4",
      "gradient-hero": "linear-gradient(135deg, #0e2748 0%, #12305c 55%, #25507f 100%)",
      "gradient-gold": "linear-gradient(135deg, #e0c179 0%, #c8a04a 100%)",
    },
  },
  {
    id: "calm",
    name: "النمط الهادئ",
    description: "رمادي دافئ وأخضر زيتوني خفيف — مريح للعين.",
    swatch: ["#4a5f52", "#6d8574", "#b99a5b", "#f7f6f2"],
    vars: {
      primary: "#4a5f52",
      "primary-foreground": "#ffffff",
      secondary: "#eceee9",
      "secondary-foreground": "#37483d",
      accent: "#efe6d3",
      "accent-foreground": "#5c4a24",
      background: "#f8f7f4",
      foreground: "#26302a",
      card: "#ffffff",
      "card-foreground": "#26302a",
      muted: "#f0efeb",
      "muted-foreground": "#63706a",
      border: "#e2e2dc",
      input: "#eaeae4",
      ring: "#6d8574",
      brand: "#4a5f52",
      "brand-foreground": "#ffffff",
      gold: "#b99a5b",
      sidebar: "#f5f4f0",
      "sidebar-primary": "#4a5f52",
      "sidebar-accent": "#eceee9",
      "gradient-hero": "linear-gradient(135deg, #3a4c41 0%, #4a5f52 55%, #6d8574 100%)",
      "gradient-gold": "linear-gradient(135deg, #d3bb85 0%, #b99a5b 100%)",
    },
  },
];

export function getPreset(id: string | null | undefined): ThemePreset {
  return THEME_PRESETS.find((p) => p.id === id) ?? THEME_PRESETS[0];
}

const MANAGED_KEYS = new Set<string>(
  THEME_PRESETS.flatMap((p) => Object.keys(p.vars)),
);

/** Apply (or clear) theme variables on the document root. */
export function applyTheme(vars: ThemeVars | null | undefined) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  MANAGED_KEYS.forEach((k) => root.style.removeProperty(`--${k}`));
  if (!vars) return;
  Object.entries(vars).forEach(([k, v]) => {
    if (v) root.style.setProperty(`--${k}`, v);
  });
}

export interface AppearanceSettings {
  preset: string;
  custom: ThemeVars | null;
}

/**
 * إعدادات المظهر.
 * المرحلة السادسة (بند 7-4): مشتقة من استعلام الإعدادات الموحّد.
 */
export function useAppearanceSettings() {
  const q = useQuery(settingsQuery);
  return {
    ...q,
    data: {
      preset: (q.data?.theme_preset as string) ?? "current",
      custom: (q.data?.theme_custom as ThemeVars | null) ?? null,
    } satisfies AppearanceSettings,
  };
}

/** Mount once (root) — keeps the document theme in sync with admin settings. */
export function useApplyAppTheme() {
  const { data } = useAppearanceSettings();
  useEffect(() => {
    if (!data) return;
    applyTheme({ ...getPreset(data.preset).vars, ...(data.custom ?? {}) });
  }, [data]);
}
