import type { StyleSpecification } from "maplibre-gl";
import { getThemeColors, type ThemeColors, type ThemeId } from "@/lib/themes";

export type Theme = "day" | "night";

const PALETTE = {
  day: {
    land: "#e9e6df", block: "#dedbd2", water: "#57bfd6", green: "#a9d59a", wood: "#97c98c", sand: "#efe3bd",
    building: "#aebfd4", buildingLine: "#9badc4", road: "#fbfaf7", casing: "#d3cfc4", major: "#ffffff",
    motorway: "#ffe3a8", rail: "#b7b2a8", path: "#a9a69d", label: "#4b5162", halo: "#f6f4ef", waterLabel: "#105e70",
  },
  night: {
    land: "#161b26", block: "#1b2130", water: "#0d3a4c", green: "#17332b", wood: "#153029", sand: "#2a2a26",
    building: "#2a3550", buildingLine: "#37456a", road: "#333d54", casing: "#111520", major: "#414d69",
    motorway: "#6a5a3a", rail: "#3a4258", path: "#536078", label: "#aab3c8", halo: "#141925", waterLabel: "#6fb6c9",
  },
};

/** An original vector style drawn over OpenStreetMap data (OpenMapTiles schema). */
function mix(a: string, b: string, amount: number) {
  const parse = (hex: string) => hex.replace("#", "").match(/.{2}/g)!.map((part) => parseInt(part, 16));
  const x = parse(a), y = parse(b);
  return "#" + x.map((value, i) => Math.round(value * (1 - amount) + y[i] * amount).toString(16).padStart(2, "0")).join("");
}

function themedPalette(theme: Theme, id: ThemeId, custom?: ThemeColors) {
  if (id === "default") return PALETTE[theme];
  if (id === "black-ops") {
    return theme === "night" ? {
      land: "#171a20", block: "#22262d", water: "#293641", green: "#252d2b", wood: "#20292a", sand: "#2b2c2f",
      building: "#282d35", buildingLine: "#414852", path: "#626d78", road: "#aeb6c0", casing: "#080a0e", major: "#c2c8d0",
      motorway: "#e3e6eb", rail: "#737d89", label: "#f2f4f7", halo: "#171a20", waterLabel: "#b7c4cf",
    } : {
      land: "#e4e5e7", block: "#d9dbde", water: "#b8c0c8", green: "#c8cdca", wood: "#b9c0bb", sand: "#e6e1d5",
      building: "#c5c9ce", buildingLine: "#979da5", path: "#a4aab1", road: "#f8f9fa", casing: "#90969e", major: "#ffffff",
      motorway: "#626971", rail: "#767d85", label: "#242a31", halo: "#f3f4f5", waterLabel: "#505963",
    };
  }
  const colors = getThemeColors(id, custom), dark = theme === "night";
  const land = dark ? mix(colors.background, "#101521", 0.91) : colors.background;
  return {
    land,
    block: dark ? mix(land, colors.secondary, 0.42) : mix(land, colors.tertiary, 0.2),
    water: dark ? mix(colors.water, "#071e35", 0.72) : colors.water,
    green: dark ? mix(land, colors.quaternary, 0.32) : mix(land, colors.quaternary, 0.58),
    wood: dark ? mix(land, colors.secondary, 0.34) : mix(land, colors.secondary, 0.22),
    sand: dark ? mix(land, colors.tertiary, 0.18) : mix(land, colors.tertiary, 0.48),
    building: dark ? mix(land, colors.secondary, 0.5) : mix(land, colors.tertiary, 0.48),
    buildingLine: dark ? mix(land, colors.secondary, 0.76) : colors.secondary,
    road: dark ? mix(land, "#9da7ba", 0.34) : "#fffefa",
    casing: dark ? mix(land, "#080c14", 0.48) : mix(land, colors.secondary, 0.16),
    path: dark ? mix(land, colors.secondary, 0.52) : mix(land, colors.secondary, 0.3),
    major: dark ? mix(land, "#9da7ba", 0.38) : "#ffffff",
    motorway: dark ? mix(colors.accent, "#191321", 0.38) : colors.accent,
    rail: dark ? mix(land, colors.secondary, 0.65) : mix(land, colors.secondary, 0.45),
    label: dark ? "#edf1fb" : "#303747",
    halo: dark ? land : mix(land, "#ffffff", 0.62),
    waterLabel: dark ? mix(colors.water, "#ffffff", 0.6) : colors.secondary,
  };
}

/** An original vector style drawn over OpenStreetMap data (OpenMapTiles schema). */
export function mapStyle(theme: Theme, palette: ThemeId = "default", custom?: ThemeColors): StyleSpecification {
  const c = themedPalette(theme, palette, custom);
  const width = (z12: number, z18: number) =>
    ["interpolate", ["exponential", 1.6], ["zoom"], 12, z12, 18, z18] as unknown as number;
  const cls = (...v: string[]) => ["match", ["get", "class"], v, true, false] as unknown as boolean;
  const round = { "line-cap": "round" as const, "line-join": "round" as const };
  const tiers = [
    { id: "minor", classes: ["minor", "service", "track"], w: [1, 16], color: c.road, min: 12 },
    { id: "mid", classes: ["secondary", "tertiary"], w: [2.5, 24], color: c.major, min: 9 },
    { id: "main", classes: ["primary", "trunk"], w: [3.5, 30], color: c.major, min: 6 },
    { id: "motorway", classes: ["motorway"], w: [3.5, 30], color: c.motorway, min: 4 },
  ];
  const text = {
    "text-color": c.label,
    "text-halo-color": c.halo,
    "text-halo-width": palette === "black-ops" ? 2.2 : 1.6,
    "text-halo-blur": 0.25,
  };
  const name = ["coalesce", ["get", "name:latin"], ["get", "name"]] as unknown as string;

  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      omt: {
        type: "vector",
        url: "https://tiles.openfreemap.org/planet",
        attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": c.land } },
      { id: "landuse", type: "fill", source: "omt", "source-layer": "landuse", filter: cls("residential", "commercial", "industrial", "retail"), paint: { "fill-color": c.block, "fill-opacity": 0.7 } },
      { id: "cover", type: "fill", source: "omt", "source-layer": "landcover", paint: { "fill-color": ["match", ["get", "class"], "wood", c.wood, "grass", c.green, "sand", c.sand, c.land] } },
      { id: "park", type: "fill", source: "omt", "source-layer": "park", paint: { "fill-color": c.green, "fill-opacity": 0.8 } },
      { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": c.water } },
      { id: "waterway", type: "line", source: "omt", "source-layer": "waterway", paint: { "line-color": c.water, "line-width": width(1, 8) } },
      { id: "building", type: "fill", source: "omt", "source-layer": "building", minzoom: 13, paint: { "fill-color": c.building, "fill-outline-color": c.buildingLine } },
      { id: "path", type: "line", source: "omt", "source-layer": "transportation", minzoom: 14, filter: cls("path", "pedestrian"), paint: { "line-color": c.path, "line-width": width(0.7, 5.5), "line-dasharray": [2, 1] } },
      { id: "rail", type: "line", source: "omt", "source-layer": "transportation", minzoom: 11, filter: cls("rail", "transit"), paint: { "line-color": c.rail, "line-width": width(0.8, 3), "line-dasharray": [3, 1] } },
      ...tiers.map((t) => ({ id: `${t.id}-casing`, type: "line" as const, source: "omt", "source-layer": "transportation", minzoom: t.min, filter: cls(...t.classes), layout: round, paint: { "line-color": c.casing, "line-width": width(t.w[0] + 1.2, t.w[1] + 3) } })),
      ...tiers.map((t) => ({ id: t.id, type: "line" as const, source: "omt", "source-layer": "transportation", minzoom: t.min, filter: cls(...t.classes), layout: round, paint: { "line-color": t.color, "line-width": width(t.w[0], t.w[1]) } })),
      { id: "road-label", type: "symbol", source: "omt", "source-layer": "transportation_name", minzoom: palette === "black-ops" ? 13 : 14, layout: { "text-field": name, "text-font": ["Noto Sans Regular"], "text-size": palette === "black-ops" ? ["interpolate", ["linear"], ["zoom"], 13, 11, 18, 13] : 11, "symbol-placement": "line", "text-max-angle": 35 }, paint: text },
      { id: "water-label", type: "symbol", source: "omt", "source-layer": "water_name", layout: { "text-field": name, "text-font": ["Noto Sans Regular"], "text-size": 12 }, paint: { "text-color": c.waterLabel } },
      { id: "place", type: "symbol", source: "omt", "source-layer": "place", filter: cls("city", "town", "village", "suburb", "neighbourhood", "country"), layout: { "text-field": name, "text-font": ["Noto Sans Bold"], "text-size": palette === "black-ops" ? ["match", ["get", "class"], "country", 15, "city", 17, "town", 14, 12] : ["match", ["get", "class"], "country", 14, "city", 16, "town", 13, 11], "text-transform": "uppercase", "text-letter-spacing": 0.08 }, paint: text },
    ],
  };
}
