export type ThemeId = "default" | "vice-sunrise" | "black-ops" | "defender" | "luxury" | "custom";
export type ThemeColors = {
  accent: string;
  secondary: string;
  tertiary: string;
  quaternary: string;
  background: string;
  water: string;
};

export const DEFAULT_CUSTOM_THEME: ThemeColors = {
  accent: "#ff5c39",
  secondary: "#2b3855",
  tertiary: "#d3cfc4",
  quaternary: "#a9d59a",
  background: "#e9e6df",
  water: "#57bfd6",
};

export const THEME_PRESETS: { id: Exclude<ThemeId, "custom">; name: string; description: string; colors: ThemeColors }[] = [
  { id: "default", name: "Default", description: "The original Gamepoint look.", colors: DEFAULT_CUSTOM_THEME },
  { id: "vice-sunrise", name: "Vice Sunrise", description: "Neon pink, ocean blue and sunset tones.", colors: {
    accent: "#f648ac", secondary: "#3b63d6", tertiary: "#e28f48", quaternary: "#9b55c6", background: "#eb6a7c", water: "#70b9ec",
  }},
  { id: "black-ops", name: "Black Ops", description: "A restrained black-and-white palette.", colors: {
    accent: "#151515", secondary: "#555555", tertiary: "#a5a5a5", quaternary: "#d5d5d5", background: "#e7e7e7", water: "#aeb4bd",
  }},
  { id: "defender", name: "Defender", description: "Red, white and blue.", colors: {
    accent: "#d62839", secondary: "#244e9b", tertiary: "#f4f6fa", quaternary: "#6c91c6", background: "#edf2f8", water: "#9bc9e8",
  }},
  { id: "luxury", name: "Luxury", description: "Ivory, champagne and gold.", colors: {
    accent: "#c8a34a", secondary: "#816a37", tertiary: "#f1dfab", quaternary: "#e9d9b1", background: "#f8f4e9", water: "#d9c48d",
  }},
];

export function getThemeColors(id: ThemeId | undefined, custom?: ThemeColors): ThemeColors {
  if (id === "custom" && custom) return custom;
  return THEME_PRESETS.find((theme) => theme.id === (id ?? "default"))?.colors ?? DEFAULT_CUSTOM_THEME;
}
