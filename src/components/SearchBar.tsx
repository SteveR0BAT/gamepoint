"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { History, MapPin, Search, X } from "lucide-react";
import { categoryName, markerLook, titleOf } from "@/lib/describe";
import { findTemplate } from "@/lib/templates";
import type { LatLng } from "@/lib/geo";
import type { Marker, Template } from "@/lib/types";
import { api } from "./api";
import { Icon } from "./icons";
import { searchText } from "./searchText";

export type Place = LatLng & { name: string; address: string };

type Props = {
  markers: Marker[];
  templates: Template[];
  near: () => LatLng;
  onMarker: (m: Marker) => void;
  onPlace: (p: Place) => void;
};

export default function SearchBar({ markers, templates, near, onMarker, onPlace }: Props) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const input = useRef<HTMLInputElement>(null);
  const nearRef = useRef(near);
  useEffect(() => void (nearRef.current = near));

  useEffect(() => {
    const text = q.trim();
    setPlaces([]);
    if (text.length < 3) { setState("idle"); return; }
    let live = true;
    setState("busy");
    const timer = setTimeout(async () => {
      const c = nearRef.current();
      try {
        const r = await api<{ places: Place[] }>(`/api/geocode?q=${encodeURIComponent(text)}&lat=${c.lat}&lng=${c.lng}`);
        if (live) { setPlaces(r.places); setState("idle"); }
      } catch { if (live) setState("error"); }
    }, 350);
    return () => { live = false; clearTimeout(timer); };
  }, [q]);

  const needle = q.trim().toLowerCase();
  const mine = useMemo(
    () => (needle ? markers.filter((m) => searchText(m, findTemplate(m.templateKey, templates)).includes(needle)).slice(0, 5) : []),
    [needle, markers, templates],
  );
  // Previously used locations, newest first.
  const saved = useMemo(() => {
    const seen = new Map<string, Place>();
    for (const m of [...markers].reverse()) {
      if (m.placeName && !seen.has(m.placeName)) seen.set(m.placeName, { name: m.placeName, address: m.address, lat: m.lat, lng: m.lng });
    }
    return [...seen.values()].filter((p) => p.name.toLowerCase().includes(needle)).slice(0, needle ? 3 : 5);
  }, [markers, needle]);

  const close = () => { setOpen(false); setQ(""); input.current?.blur(); };
  const row = "flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-white/10";
  const head = "px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-widest text-slate-500";
  const placeRow = (p: Place, i: number, icon: React.ReactNode) => (
    <button key={`${p.name}${i}`} className={row} onClick={() => { close(); onPlace(p); }}>
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10">{icon}</span>
      <span className="min-w-0"><span className="block truncate font-semibold">{p.name}</span><span className="block truncate text-xs text-slate-400">{p.address}</span></span>
    </button>
  );

  return (
    <div className="glass-search float relative focus-within:ring-2 focus-within:ring-signal" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
      <div className="flex items-center gap-2 px-3">
        <Search size={18} className="text-slate-400" />
        <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          placeholder="Search places and markers" aria-label="Search places and markers"
          className="h-12 w-full min-w-0 bg-transparent text-base !outline-none placeholder:text-slate-500" />
        {q && <button className="text-slate-400" aria-label="Clear" onClick={() => { setQ(""); input.current?.focus(); }}><X size={18} /></button>}
      </div>
      {open && (mine.length > 0 || saved.length > 0 || places.length > 0 || needle.length >= 3) && (
        <div className="glass-search-results ui-panel-enter absolute inset-x-0 top-[calc(100%+6px)] z-10 max-h-[60dvh] overflow-y-auto rounded-xl bg-ink pb-1 shadow-2xl">
          {mine.length > 0 && <p className={head}>My markers</p>}
          {mine.map((m) => {
            const t = findTemplate(m.templateKey, templates);
            const look = markerLook(m, t);
            return (
              <button key={m.id} className={row} onClick={() => { close(); onMarker(m); }}>
                <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: look.color }}><Icon name={look.icon} size={16} /></span>
                <span className="min-w-0"><span className="block truncate font-semibold">{titleOf(m, t)}</span><span className="block truncate text-xs text-slate-400">{categoryName(m, t)} · {m.placeName}</span></span>
              </button>
            );
          })}
          {saved.length > 0 && <p className={head}>Saved locations</p>}
          {saved.map((p, i) => placeRow(p, i, <History size={16} />))}
          {needle.length >= 3 && <p className={head}>{state === "busy" ? "Searching…" : state === "error" ? "Place search is unavailable" : places.length ? "Places" : "No places found"}</p>}
          {places.map((p, i) => placeRow(p, i, <MapPin size={16} />))}
        </div>
      )}
    </div>
  );
}
