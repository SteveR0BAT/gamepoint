"use client";

import { LngLatBounds, Map as MapLibre, Marker as MapMarker, AttributionControl, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type RefObject } from "react";
import { createPortal } from "react-dom";
import Supercluster from "supercluster";
import { Check } from "lucide-react";
import type { LatLng } from "@/lib/geo";
import { distanceMeters, formatDistance } from "@/lib/geo";
import { describe, markerInitials, markerLook, titleOf } from "@/lib/describe";
import { findTemplate } from "@/lib/templates";
import { phaseOf } from "@/lib/time";
import type { Marker, Template } from "@/lib/types";
import { getThemeColors, type ThemeColors, type ThemeId } from "@/lib/themes";
import { MarkerGlyph } from "./icons";
import { mapStyle, type Theme } from "./mapStyle";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

export type MapApi = {
  flyTo: (p: LatLng, zoom?: number) => void;
  fit: (points: LatLng[]) => void;
  zoomBy: (d: number) => void;
  center: () => LatLng;
};

export type Draft = LatLng & { icon: string; color: string; noIcon?: boolean; label?: string };

type Props = {
  apiRef: Ref<MapApi>;
  theme: Theme;
  palette: ThemeId;
  customColors: ThemeColors;
  markers: Marker[];
  templates: Template[];
  selectedId: string | null;
  draft: Draft | null;
  me: LatLng | null;
  cardRef: RefObject<HTMLDivElement | null>;
  onSelect: (id: string | null) => void;
  onDraft: (p: LatLng) => void;
  onDraftMove: (p: LatLng) => void;
  onReady: () => void;
};

type Pin = { key: string; lat: number; lng: number; ids: string[]; clusterId?: number };

const VIEW_KEY = "gamepoint.view";

function useHtmlMarker(map: MapLibre | null, p: LatLng, anchor: "bottom" | "center", draggable = false) {
  const [el] = useState(() => document.createElement("div"));
  const ref = useRef<MapMarker | null>(null);
  useEffect(() => {
    if (!map) return;
    const mk = new MapMarker({ element: el, anchor, draggable }).setLngLat([p.lng, p.lat]).addTo(map);
    ref.current = mk;
    return () => void mk.remove();
    // Position is updated separately so the marker is not recreated on every move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, el, anchor, draggable]);
  useEffect(() => void ref.current?.setLngLat([p.lng, p.lat]), [p.lat, p.lng]);
  return { el, ref };
}

function locationAccent(accent: string, theme: Theme) {
  const channels = accent.replace("#", "").match(/.{2}/g)?.map((part) => parseInt(part, 16)) ?? [22, 119, 255];
  const [r, g, b] = channels.map((value) => value / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const target = theme === "night" && luminance < 0.42
    ? "#ffffff"
    : theme === "day" && luminance > 0.72 ? "#161b26" : null;
  if (!target) return accent;
  const amount = theme === "night" ? (luminance < 0.12 ? 0.62 : 0.45) : 0.38;
  const base = channels;
  const other = target.replace("#", "").match(/.{2}/g)!.map((part) => parseInt(part, 16));
  return "#" + base.map((value, i) => Math.round(value * (1 - amount) + other[i] * amount).toString(16).padStart(2, "0")).join("");
}

function HtmlMarker({ map, at, anchor = "bottom", z, children }: { map: MapLibre; at: LatLng; anchor?: "bottom" | "center"; z?: number; children: React.ReactNode }) {
  const { el } = useHtmlMarker(map, at, anchor);
  useEffect(() => void (el.style.zIndex = String(z ?? 1)), [el, z]);
  return createPortal(children, el);
}

function DraftPin({ map, draft, onMove }: { map: MapLibre; draft: Draft; onMove: (p: LatLng) => void }) {
  const { el, ref } = useHtmlMarker(map, draft, "bottom", true);
  useEffect(() => {
    el.style.zIndex = "30";
    const mk = ref.current;
    const end = () => {
      const { lat, lng } = mk!.getLngLat();
      onMove({ lat, lng });
    };
    mk?.on("dragend", end);
    return () => void mk?.off("dragend", end);
  }, [el, ref, onMove]);
  return createPortal(
    <div className="pin pin-selected pin-draft" style={{ "--c": draft.color } as React.CSSProperties}>
      <span className="pin-body text-white"><MarkerGlyph name={draft.icon} label={draft.label ?? ""} noIcon={draft.noIcon === true} size={20} /></span>
    </div>,
    el,
  );
}

export default function MapView(props: Props) {
  const { apiRef, theme, palette, customColors, markers, templates, selectedId, draft, me, cardRef } = props;
  const liveLocationColor = useMemo(() => locationAccent(getThemeColors(palette, customColors).accent, theme), [palette, customColors, theme]);
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [view, setView] = useState(0);
  const [failed, setFailed] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const cb = useRef(props);
  useEffect(() => void (cb.current = props));

  useEffect(() => {
    let saved = { lat: 51.5136, lng: -0.11, zoom: 12.2 };
    try { saved = { ...saved, ...JSON.parse(localStorage.getItem(VIEW_KEY) ?? localStorage.getItem("pinfold.view") ?? "{}") }; } catch {}
    let m: MapLibre;
    try {
      m = new MapLibre({
        container: container.current!, style: mapStyle(cb.current.theme, cb.current.palette, cb.current.customColors), center: [saved.lng, saved.lat], zoom: saved.zoom,
        attributionControl: false, pitchWithRotate: false, dragRotate: false,
      });
    } catch {
      setFailed(true);
      cb.current.onReady();
      return;
    }
    m.addControl(new AttributionControl({ compact: true }), "bottom-right");
    m.touchZoomRotate.disableRotation();
    const moved = () => {
      const c = m.getCenter();
      try { localStorage.setItem(VIEW_KEY, JSON.stringify({ lat: c.lat, lng: c.lng, zoom: m.getZoom() })); localStorage.removeItem("pinfold.view"); } catch {}
      setView((v) => v + 1);
    };
    m.on("moveend", moved);
    m.on("click", (e) => {
      if ((e.originalEvent.target as HTMLElement).closest(".maplibregl-marker")) return;
      if (cb.current.draft) cb.current.onDraftMove(e.lngLat);
      else cb.current.onSelect(null);
    });
    m.on("contextmenu", (e) => cb.current.onDraft(e.lngLat));
    let lastTouchTap: { time: number; x: number; y: number } | null = null;
    let touchCreatedAt = 0;
    m.on("touchend", (e) => {
      const touch = e.originalEvent.changedTouches[0];
      if (!touch || cb.current.draft || (e.originalEvent.target as HTMLElement).closest(".maplibregl-marker")) return;
      const rect = m.getContainer().getBoundingClientRect();
      const tap = { time: Date.now(), x: touch.clientX - rect.left, y: touch.clientY - rect.top };
      if (lastTouchTap && tap.time - lastTouchTap.time < 360 && Math.hypot(tap.x - lastTouchTap.x, tap.y - lastTouchTap.y) < 28) {
        lastTouchTap = null;
        touchCreatedAt = tap.time;
        if (e.originalEvent.cancelable) e.originalEvent.preventDefault();
        cb.current.onDraft(e.lngLat);
      } else {
        lastTouchTap = tap;
      }
    });
    m.on("dblclick", (e) => {
      if (Date.now() - touchCreatedAt < 550 || cb.current.draft) return;
      if ((e.originalEvent.target as HTMLElement).closest(".maplibregl-marker")) return;
      e.preventDefault();
      cb.current.onDraft(e.lngLat);
    });
    // Long press on touch screens.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => clearTimeout(timer);
    m.on("touchstart", (e) => {
      cancel();
      if (e.points.length === 1) timer = setTimeout(() => cb.current.onDraft(e.lngLat), 550);
    });
    for (const ev of ["touchend", "touchcancel", "movestart", "zoomstart"] as const) m.on(ev, cancel);
    setMap(m);
    moved();
    cb.current.onReady();
    return () => { cancel(); m.remove(); };
  }, []);

  useEffect(() => void map?.setStyle(mapStyle(theme, palette, customColors)), [map, theme, palette, customColors]);

  useImperativeHandle(apiRef, () => ({
    flyTo: (p, zoom) => {
      if (!map) return;
      const mobile = window.innerWidth < 768;
      map.easeTo({ center: [p.lng, p.lat], zoom: zoom ?? Math.max(map.getZoom(), 14.5), offset: [0, mobile ? -map.getContainer().clientHeight * 0.18 : 0], duration: 700 });
    },
    fit: (points) => {
      if (!map || !points.length) return;
      const b = new LngLatBounds();
      points.forEach((p) => b.extend([p.lng, p.lat]));
      const mobile = window.innerWidth < 768;
      map.fitBounds(b, { padding: mobile ? { top: 150, bottom: 210, left: 40, right: 70 } : { top: 130, bottom: 100, left: 150, right: 190 }, maxZoom: 15, duration: 700 });
    },
    zoomBy: (d) => void map?.easeTo({ zoom: map.getZoom() + d, duration: 250 }),
    center: () => {
      const c = map?.getCenter();
      return c ? { lat: c.lat, lng: c.lng } : { lat: 51.5136, lng: -0.11 };
    },
  }), [map]);

  const byId = useMemo(() => new Map(markers.map((m) => [m.id, m])), [markers]);
  const index = useMemo(() => {
    // The selected marker is never swallowed by a cluster.
    const sc = new Supercluster<{ id: string }>({ radius: 52, maxZoom: 16 });
    sc.load(markers.filter((m) => m.id !== selectedId).map((m) => ({ type: "Feature", properties: { id: m.id }, geometry: { type: "Point", coordinates: [m.lng, m.lat] } })));
    return sc;
  }, [markers, selectedId]);

  const pins: Pin[] = useMemo(() => {
    if (!map) return [];
    const b = map.getBounds();
    const found = index.getClusters([Math.max(-180, b.getWest() - 0.02), b.getSouth() - 0.02, Math.min(180, b.getEast() + 0.02), b.getNorth() + 0.02], Math.floor(map.getZoom()));
    const out: Pin[] = found.map((f) => {
      const [lng, lat] = f.geometry.coordinates;
      const p = f.properties as { cluster?: boolean; cluster_id?: number; id?: string };
      return p.cluster
        ? { key: `c${p.cluster_id}`, lat, lng, clusterId: p.cluster_id, ids: index.getLeaves(p.cluster_id!, Infinity).map((l) => l.properties.id) }
        : { key: p.id!, lat, lng, ids: [p.id!] };
    });
    const sel = selectedId ? byId.get(selectedId) : null;
    if (sel) out.push({ key: sel.id, lat: sel.lat, lng: sel.lng, ids: [sel.id] });
    return out;
    // `view` re-runs clustering after the camera moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, index, view, selectedId, byId]);

  const centeredMarker = useMemo(() => {
    if (!map || selectedId || draft) return null;
    const width = map.getContainer().clientWidth, height = map.getContainer().clientHeight;
    let nearest: Marker | null = null, nearestDistance = Infinity;
    for (const marker of markers) {
      const point = map.project([marker.lng, marker.lat]);
      const dx = point.x - width / 2, dy = point.y - height / 2;
      const distance = Math.hypot(dx, dy);
      if (Math.abs(dx) <= 19 && Math.abs(dy) <= 25 && distance < nearestDistance) {
        nearest = marker;
        nearestDistance = distance;
      }
    }
    return nearest;
  }, [map, view, markers, selectedId, draft]);

  const previewMarker = (hoveredId ? byId.get(hoveredId) : null) ?? centeredMarker;
  const previewPosition = useMemo(() => {
    if (!map || !previewMarker || selectedId === previewMarker.id) return null;
    const width = map.getContainer().clientWidth, height = map.getContainer().clientHeight;
    const point = hoveredId === previewMarker.id
      ? map.project([previewMarker.lng, previewMarker.lat])
      : { x: width / 2, y: height / 2 };
    const left = Math.max(8, Math.min(point.x + 18, width - 246));
    const top = Math.max(8, Math.min(point.y - 92, height - 104));
    return { left, top };
  }, [map, previewMarker, hoveredId, selectedId, view]);

  // Keep the desktop info card attached to its marker.
  const place = useCallback(() => {
    const card = cardRef.current;
    if (!card || !map) return;
    const sel = selectedId ? byId.get(selectedId) : null;
    if (!sel || window.innerWidth < 768) {
      card.style.cssText = "";
      return;
    }
    const p = map.project([sel.lng, sel.lat]);
    const { clientWidth: W, clientHeight: H } = map.getContainer();
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const right = p.x + 52 + w < W - 70;
    const left = right ? p.x + 52 : p.x - 52 - w;
    card.style.left = `${Math.max(88, Math.min(left, W - w - 70))}px`;
    card.style.top = `${Math.max(16, Math.min(p.y - 90, H - h - 24))}px`;
    card.dataset.side = right ? "right" : "left";
  }, [map, selectedId, byId, cardRef]);

  useEffect(() => {
    if (!map) return;
    const frame = requestAnimationFrame(place);
    const observer = new ResizeObserver(place);
    if (cardRef.current) observer.observe(cardRef.current);
    map.on("move", place);
    map.on("resize", place);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); map.off("move", place); map.off("resize", place); };
  }, [map, place, cardRef]);

  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" role="application" aria-label="Map" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-[12] grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center" aria-hidden>
        <span className="absolute size-4 rounded-full border border-white/90 shadow-[0_1px_4px_rgba(0,0,0,0.8)]"/>
        <span className="size-1.5 rounded-full bg-[#171b24] ring-1 ring-white"/>
      </div>
      {previewMarker && previewPosition && (
        <div className="pointer-events-none absolute z-30 w-[230px] rounded-lg border border-white/15 bg-[#121724]/95 p-3 text-white shadow-xl backdrop-blur-sm" style={previewPosition}>
          <div className="flex items-center gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded text-white" style={{background:markerLook(previewMarker,findTemplate(previewMarker.templateKey,templates)).color}}>
              <MarkerGlyph name={markerLook(previewMarker,findTemplate(previewMarker.templateKey,templates)).icon} label={markerInitials(previewMarker,findTemplate(previewMarker.templateKey,templates))} noIcon={markerLook(previewMarker,findTemplate(previewMarker.templateKey,templates)).noIcon} size={17}/>
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold uppercase tracking-wide text-slate-400">{findTemplate(previewMarker.templateKey,templates).name}</span>
              <span className="block truncate font-display text-base font-bold uppercase">{titleOf(previewMarker,findTemplate(previewMarker.templateKey,templates))}</span>
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-xs leading-snug text-slate-200">{describe(previewMarker,findTemplate(previewMarker.templateKey,templates))}</p>
          {previewMarker.placeName && <p className="mt-1 truncate text-[10px] text-slate-400">{previewMarker.placeName}</p>}
        </div>
      )}
      {failed && <p className="absolute inset-0 grid place-items-center p-8 text-center font-semibold">The map needs WebGL, which this browser has turned off.</p>}
      {map && pins.map((pin) => {
        if (pin.clusterId !== undefined) {
          const colors = pin.ids.map((id) => { const m = byId.get(id); return m ? markerLook(m, findTemplate(m.templateKey, templates)).color : "#888"; });
          const ring = colors.map((c, i) => `${c} ${(i / colors.length) * 360}deg ${((i + 1) / colors.length) * 360}deg`).join(",");
          return (
            <HtmlMarker key={pin.key} map={map} at={pin} anchor="center">
              <button className="cluster" style={{ background: `conic-gradient(${ring})` }} aria-label={`${pin.ids.length} markers, zoom in`}
                onClick={() => map.easeTo({ center: [pin.lng, pin.lat], zoom: Math.min(18, index.getClusterExpansionZoom(pin.clusterId!) + 0.3) })}>
                <span>{pin.ids.length}</span>
              </button>
            </HtmlMarker>
          );
        }
        const m = byId.get(pin.ids[0]);
        if (!m) return null;
        const t = findTemplate(m.templateKey, templates);
        const look = markerLook(m, t);
        const phase = phaseOf(m);
        const selected = m.id === selectedId;
        return (
          <HtmlMarker key={pin.key} map={map} at={m} z={selected ? 20 : phase === "completed" ? 0 : 2}>
            <button className={`pin pin-${phase} ${selected ? "pin-selected" : ""}`} style={{ "--c": look.color } as React.CSSProperties}
              onClick={() => props.onSelect(m.id)} onMouseEnter={() => setHoveredId(m.id)} onMouseLeave={() => setHoveredId((id) => id === m.id ? null : id)}
              aria-label={titleOf(m, t)} aria-pressed={selected} title={titleOf(m, t)}>
              <span className="pin-body"><MarkerGlyph name={look.icon} label={markerInitials(m,t)} noIcon={look.noIcon} size={selected ? 24 : 18} /></span>
              {phase === "completed" && <span className="pin-badge bg-emerald-600"><Check size={10} strokeWidth={4} /></span>}
              {phase === "overdue" && <span className="pin-badge bg-red-600">!</span>}
              {selected && me && <span className="pin-distance">{formatDistance(distanceMeters(me, m))}</span>}
            </button>
          </HtmlMarker>
        );
      })}
      {map && draft && <DraftPin map={map} draft={draft} onMove={props.onDraftMove} />}
      {map && me && <HtmlMarker map={map} at={me} anchor="center" z={1}><div className="me-dot" style={{ "--me-color": liveLocationColor } as React.CSSProperties} aria-label="Your live location" title="Your live location" /></HtmlMarker>}
    </div>
  );
}
