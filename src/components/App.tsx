"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarClock, Check, LayoutTemplate, List, LocateFixed, Map as MapIcon, Maximize, Minus, Plus, Settings as SettingsIcon,
  SlidersHorizontal, WifiOff, X,
} from "lucide-react";
import { markerInitials, markerLook } from "@/lib/describe";
import { distanceMeters, type LatLng } from "@/lib/geo";
import { findTemplate } from "@/lib/templates";
import { addDays, effectiveDate, formatDay, isoDate, occurrenceFrom, parseDate, phaseOf } from "@/lib/time";
import type { Marker, MarkerInput, Template, User } from "@/lib/types";
import { api, ApiError } from "./api";
import AuthDialog from "./AuthDialog";
import { Icon } from "./icons";
import InfoCard from "./InfoCard";
import MapView, { type Draft, type MapApi } from "./MapView";
import MarkerForm from "./MarkerForm";
import { Agenda, MarkerList, Templates } from "./Panels";
import { useReminders } from "./reminders";
import SearchBar, { type Place } from "./SearchBar";
import Settings, { type Prefs } from "./Settings";
import { DEFAULT_CUSTOM_THEME, getThemeColors } from "@/lib/themes";

type Panel = "agenda" | "list" | "templates" | "settings";
type Form = { id?: string; value: MarkerInput; autoPlace: boolean };
type Toast = { text: string; action?: string; run?: () => void };
type Data = { markers: Marker[]; templates: Template[] };

const PANELS: [Panel, string, typeof List][] = [
  ["agenda", "Agenda", CalendarClock], ["list", "Markers", List], ["templates", "Templates", LayoutTemplate], ["settings", "Settings", SettingsIcon],
];
const CACHE = "gamepoint.cache";
const PREFS = "gamepoint.prefs";
const DEFAULT_PREFS: Prefs = { theme: "day", palette: "default", customColors: DEFAULT_CUSTOM_THEME, gamepointPlus: false, h24: false, alerts: true, showDone: true };

function migrateLegacyStorage() {
  for (const key of ["cache", "prefs", "template", "fired"]) {
    const oldKey = `pinfold.${key}`, newKey = `gamepoint.${key}`;
    const oldValue = localStorage.getItem(oldKey);
    if (oldValue !== null) {
      if (localStorage.getItem(newKey) === null) localStorage.setItem(newKey, oldValue);
      localStorage.removeItem(oldKey);
    }
  }
}

const blank = (p: LatLng, templateKey: string, placeName = "", address = ""): MarkerInput => ({
  templateKey, data: {}, lat: p.lat, lng: p.lng, placeName, address, date: "", time: "", status: "open", recurrence: "none", reminders: [],
});

export default function App() {
  const [user, setUser] = useState<User | null>();
  const [data, setData] = useState<Data>({ markers: [], templates: [] });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [formExpanded, setFormExpanded] = useState(false);
  const [moving, setMoving] = useState<(LatLng & { id: string }) | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [when, setWhen] = useState("any");
  const [status, setStatus] = useState("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [me, setMe] = useState<LatLng | null>(null);
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [toast, setToast] = useState<Toast | null>(null);
  const [offline, setOffline] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [tick, setTick] = useState(0);
  const map = useRef<MapApi>(null);
  const card = useRef<HTMLDivElement>(null);
  const fitPending = useRef(false);
  const watch = useRef<number | null>(null);
  const geoSeq = useRef(0);
  const state = useRef({ form, moving, data });
  useEffect(() => void (state.current = { form, moving, data }));

  const { markers, templates } = data;
  const say = useCallback((text: string, action?: string, run?: () => void) => setToast({ text, action, run }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.action ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const setPrefs = (p: Prefs) => { setPrefsState(p); localStorage.setItem(PREFS, JSON.stringify(p)); };

  const signedOut = useCallback(() => {
    localStorage.removeItem(CACHE);
    localStorage.removeItem("gamepoint.fired");
    setUser(null); setData({ markers: [], templates: [] }); setSelectedId(null); setForm(null); setMoving(null); setPanel(null); setHidden([]);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const fresh = await api<Data>("/api/data");
      setData(fresh);
      setOffline(false);
      return fresh;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) signedOut();
      else if (e instanceof ApiError && e.status === 0) setOffline(true);
    }
    return null;
  }, [signedOut]);

  const boot = useCallback(async () => {
    try {
      const r = await api<{ user: User | null }>("/api/auth");
      setOffline(false);
      if (!r.user) return signedOut();
      setUser(r.user);
      await refresh();
    } catch {
      // Offline: fall back to the last synchronised copy.
      try {
        const c = JSON.parse(localStorage.getItem(CACHE) ?? "");
        setUser(c.user); setData(c.data); setOffline(true);
      } catch { setUser(null); }
    }
  }, [refresh, signedOut]);

  const startWatching = useCallback((focus: boolean) => {
    if (!("geolocation" in navigator)) return say("Location isn't available in this browser");
    let first = focus;
    const ok = (g: GeolocationPosition) => {
      const p = { lat: g.coords.latitude, lng: g.coords.longitude };
      setMe(p);
      if (first) { first = false; map.current?.flyTo(p, 15); }
    };
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = navigator.geolocation.watchPosition(ok, (e) => {
      if (e.code === 1) say("Location permission is off");
      else if (focus) say("Couldn't get your location");
    }, { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 });
  }, [say]);

  useEffect(() => {
    migrateLegacyStorage();
    try { const saved = JSON.parse(localStorage.getItem(PREFS) ?? "{}"); setPrefsState({ ...DEFAULT_PREFS, ...saved, palette: saved.palette ?? "default", customColors: { ...DEFAULT_CUSTOM_THEME, ...(saved.customColors ?? {}) }, gamepointPlus: saved.gamepointPlus === true }); } catch {}
    boot();
    navigator.permissions?.query({ name: "geolocation" }).then((p) => { if (p.state === "granted") startWatching(false); }).catch(() => {});
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register((process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/sw.js").catch(() => {});
    return () => { if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); watch.current = null; };
  }, [boot, startWatching]);

  // Keep devices in step: poll, and refresh whenever the app regains focus.
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const sync = () => { if (!document.hidden) { refresh(); setTick((t) => t + 1); } };
    const timer = setInterval(sync, 20_000);
    window.addEventListener("focus", sync);
    window.addEventListener("online", sync);
    const off = () => setOffline(true);
    window.addEventListener("offline", off);
    return () => { clearInterval(timer); window.removeEventListener("focus", sync); window.removeEventListener("online", sync); window.removeEventListener("offline", off); };
  }, [userId, refresh]);

  useEffect(() => {
    if (user) localStorage.setItem(CACHE, JSON.stringify({ user, data }));
  }, [user, data]);

  useEffect(() => {
    if (mapReady && fitPending.current && markers.length) { fitPending.current = false; map.current?.fit(markers); }
  }, [mapReady, markers]);

  const wantsGeo = prefs.alerts && markers.some((m) => m.status === "open" && m.reminders.some((r) => r.kind !== "before"));
  useEffect(() => { if (wantsGeo && watch.current === null) startWatching(false); }, [wantsGeo, startWatching]);

  useReminders(markers, templates, me, prefs.alerts, prefs.h24, (id, title) => say(`🔔 ${title}`, "View", () => openById(id)));

  const selected = markers.find((m) => m.id === selectedId) ?? null;

  const visible = useMemo(() => {
    const today = isoDate(new Date());
    const week = isoDate(addDays(new Date(), 7));
    return markers.filter((m) => {
      const phase = phaseOf(m);
      const date = effectiveDate(m);
      if (moving?.id === m.id || form?.id === m.id) return false;
      if (m.id === selectedId) return true;
      if (hidden.includes(m.templateKey)) return false;
      if (!prefs.showDone && phase === "completed" && status !== "completed") return false;
      if (status === "open" && m.status !== "open") return false;
      if ((status === "overdue" || status === "completed" || status === "cancelled") && phase !== status) return false;
      if (when === "today" && date !== today) return false;
      if (when === "week" && (!date || date < today || date > week)) return false;
      return true;
    });
    // `tick` re-evaluates time-dependent states.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers, hidden, when, status, prefs.showDone, selectedId, moving?.id, form?.id, tick]);

  const openById = (id: string) => {
    const m = state.current.data.markers.find((x) => x.id === id);
    if (!m) return;
    setForm(null); setMoving(null); setSelectedId(id);
    if (window.innerWidth < 768) setPanel(null);
    map.current?.flyTo(m);
  };

  const lookupPlace = useCallback(async (p: LatLng) => {
    const seq = ++geoSeq.current;
    setLocating(true);
    let found: Place | undefined;
    try { found = (await api<{ places: Place[] }>(`/api/geocode?lat=${p.lat}&lng=${p.lng}`)).places[0]; } catch {}
    if (seq !== geoSeq.current) return undefined;
    setLocating(false);
    return found;
  }, []);

  const fillPlace = useCallback(async (p: LatLng) => {
    const found = await lookupPlace(p);
    if (found) setForm((f) => (f && f.autoPlace && f.value.lat === p.lat && f.value.lng === p.lng ? { ...f, value: { ...f.value, placeName: found.name, address: found.address } } : f));
  }, [lookupPlace]);

  const startCreate = useCallback((p: LatLng, place?: { name: string; address: string }) => {
    if (!user) return;
    let key = localStorage.getItem("gamepoint.template") ?? "meeting";
    key = findTemplate(key, state.current.data.templates).key;
    geoSeq.current++;
    setLocating(false);
    setSelectedId(null); setMoving(null); setPanel(null); setFormExpanded(false);
    setForm({ value: blank(p, key, place?.name, place?.address), autoPlace: !place });
    map.current?.flyTo(p);
    if (!place) fillPlace({ lat: p.lat, lng: p.lng });
  }, [user, offline, say, fillPlace]);

  const moveDraft = useCallback((p: LatLng) => {
    const at = { lat: p.lat, lng: p.lng };
    if (state.current.moving) return setMoving({ ...state.current.moving, ...at });
    setForm((f) => f && { ...f, value: { ...f.value, ...at, ...(f.autoPlace ? { placeName: "", address: "" } : {}) } });
    if (state.current.form?.autoPlace) fillPlace(at);
  }, [fillPlace]);

  const useMyLocation = () => {
    navigator.geolocation?.getCurrentPosition(
      (g) => {
        const p = { lat: g.coords.latitude, lng: g.coords.longitude };
        setMe(p);
        setForm((f) => f && { ...f, autoPlace: true, value: { ...f.value, ...p, placeName: "", address: "" } });
        map.current?.flyTo(p);
        fillPlace(p);
      },
      () => say("Couldn't get your location"),
      { timeout: 10_000 },
    );
  };

  const patch = async (id: string, body: Partial<MarkerInput>) => {
    try {
      const { marker } = await api<{ marker: Marker }>(`/api/markers/${id}`, "PATCH", body);
      setData((d) => ({ ...d, markers: d.markers.map((m) => (m.id === id ? marker : m)) }));
      return true;
    } catch (e) { say((e as Error).message); return false; }
  };

  const create = async (body: MarkerInput & { id?: string }) => {
    try {
      const { marker } = await api<{ marker: Marker }>("/api/markers", "POST", body);
      setData((d) => ({ ...d, markers: [...d.markers, marker] }));
      return marker;
    } catch (e) { say((e as Error).message); return null; }
  };

  const save = async () => {
    if (!form || saving) return;
    setSaving(true);
    localStorage.setItem("gamepoint.template", form.value.templateKey);
    const value = { ...form.value, reminders: form.value.reminders.filter((r) => r.kind !== "before" || form.value.date) };
    const id = form.id ? ((await patch(form.id, value)) ? form.id : null) : (await create(value))?.id;
    setSaving(false);
    if (!id) return;
    setForm(null); setFormExpanded(false);
    setSelectedId(id);
    setHidden((h) => h.filter((k) => k !== value.templateKey));
    setWhen("any"); setStatus("all");
    map.current?.flyTo(value);
  };

  const remove = async (m: Marker) => {
    try {
      await api(`/api/markers/${m.id}`, "DELETE");
      setData((d) => ({ ...d, markers: d.markers.filter((x) => x.id !== m.id) }));
      setSelectedId(null);
      say("Marker deleted", "Undo", () => { create(m).then((x) => x && setSelectedId(x.id)); });
    } catch (e) { say((e as Error).message); }
  };

  const complete = async (m: Marker) => {
    if (m.status === "completed") return patch(m.id, { status: "open" });
    if (m.status === "open" && m.recurrence !== "none" && m.date) {
      // Completing a repeating activity moves it on to the next occurrence.
      const current = effectiveDate(m);
      const today = isoDate(new Date());
      const next = occurrenceFrom(m.date, m.recurrence, addDays(parseDate(current > today ? current : today), 1));
      if (await patch(m.id, { date: next })) say(`Done. Next: ${formatDay(next)}`, "Undo", () => { patch(m.id, { date: m.date }); });
      return;
    }
    return patch(m.id, { status: "completed" });
  };

  const duplicate = async (m: Marker) => {
    const { id: _id, createdAt: _c, updatedAt: _u, ...input } = m;
    const copy = await create({ ...input, status: "open", lat: m.lat - 0.00025, lng: m.lng + 0.00035 });
    if (copy) { setSelectedId(copy.id); map.current?.flyTo(copy); say("Duplicated", "Edit", () => edit(copy)); }
  };

  const edit = (m: Marker) => {
    const { id, createdAt: _c, updatedAt: _u, ...value } = m;
    setSelectedId(null); setPanel(null); setFormExpanded(false);
    setForm({ id, value, autoPlace: !value.placeName });
    map.current?.flyTo(m);
  };

  const confirmMove = async () => {
    const mv = moving;
    const m = mv && markers.find((x) => x.id === mv.id);
    if (!mv || !m) return;
    const body: Partial<MarkerInput> = { lat: mv.lat, lng: mv.lng };
    if (distanceMeters(m, mv) > 100) {
      const found = await lookupPlace(mv);
      body.placeName = found?.name ?? "";
      body.address = found?.address ?? "";
    }
    if (await patch(mv.id, body)) { setMoving(null); setSelectedId(mv.id); }
  };

  const bulk = async (ids: string[], action: "complete" | "delete") => {
    try {
      await api("/api/markers/bulk", "POST", { ids, action });
      if (action === "delete" && selectedId && ids.includes(selectedId)) setSelectedId(null);
      await refresh();
      say(`${ids.length} marker${ids.length > 1 ? "s" : ""} ${action === "delete" ? "deleted" : "completed"}`);
    } catch (e) { say((e as Error).message); }
  };

  const newAtCenter = () => startCreate(map.current!.center());

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      if (e.key === "Escape") {
        if (form) { setForm(null); setFormExpanded(false); }
        else if (moving) { setSelectedId(moving.id); setMoving(null); }
        else if (selectedId) setSelectedId(null);
        else setPanel(null);
        setFilterOpen(false);
      }
      const typing = (e.target as HTMLElement).closest("input, textarea, select");
      if (e.key.toLowerCase() === "n" && !typing && !form && user && !e.metaKey && !e.ctrlKey) { e.preventDefault(); newAtCenter(); }
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const draft: Draft | null = useMemo(() => {
    if (form) {
      const template = findTemplate(form.value.templateKey, templates);
      const look = markerLook(form.value, template);
      return { lat: form.value.lat, lng: form.value.lng, ...look, label: markerInitials(form.value, template) };
    }
    const m = moving && markers.find((x) => x.id === moving.id);
    if (!m || !moving) return null;
    const template = findTemplate(m.templateKey, templates);
    return { lat: moving.lat, lng: moving.lng, ...markerLook(m, template), label: markerInitials(m, template) };
  }, [form, moving, markers, templates]);

  const categories = useMemo(() => {
    const seen = new Map<string, { key: string; name: string; icon: string; color: string }>();
    for (const m of markers) {
      if (seen.has(m.templateKey)) continue;
      const t = findTemplate(m.templateKey, templates);
      seen.set(m.templateKey, { key: m.templateKey, name: t.name, icon: t.icon, color: t.color });
    }
    return [...seen.values()];
  }, [markers, templates]);

  const filtering = when !== "any" || status !== "all" || hidden.length > 0;
  const listProps = { markers: visible, templates, me, h24: prefs.h24, selectedId, onOpen: (m: Marker) => openById(m.id) };
  const panelTitle = PANELS.find((x) => x[0] === panel)?.[1];
  const busy = !!(form || moving);
  const themeColors = getThemeColors(prefs.palette, prefs.customColors);

  const dockButton = (key: Panel | null, label: string, I: typeof List) => (
    <button key={label} onClick={() => setPanel(panel === key ? null : key)} aria-pressed={panel === key} aria-label={label} title={label}
      className={`mobile-dock-item flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-bold uppercase tracking-wide md:size-12 md:flex-none ${panel === key ? "bg-signal text-ink" : "text-slate-400 hover:bg-white/10 hover:text-white"}`}>
      <I size={20} /><span className="md:sr-only">{label}</span>
    </button>
  );

  return (
    <main className={`relative h-dvh w-full overflow-hidden ${prefs.theme === "night" ? "bg-[#161b26]" : "bg-[#e9e6df]"} text-ink`} style={{ "--color-signal": themeColors.accent } as React.CSSProperties}>
      <MapView apiRef={map} theme={prefs.theme} palette={prefs.palette} customColors={prefs.customColors} markers={visible} templates={templates} selectedId={selectedId} draft={draft} me={me} cardRef={card}
        onSelect={(id) => (busy ? undefined : id ? openById(id) : setSelectedId(null))}
        onDraft={(p) => (moving ? moveDraft(p) : form ? moveDraft(p) : startCreate(p))}
        onDraftMove={moveDraft}
        onReady={() => setMapReady(true)} />

      {user && (
        <>
          <nav aria-label="Main" className="mobile-dock ui-dock-enter float absolute inset-x-3 bottom-[calc(8px+env(safe-area-inset-bottom))] z-40 flex rounded-[26px] px-2 py-1.5 md:inset-x-auto md:bottom-auto md:left-4 md:top-4 md:flex-col md:gap-1 md:rounded-xl md:p-1">
            <div className="relative z-[1] flex h-[58px] w-full gap-1 md:h-auto md:flex-col md:py-0">
              {dockButton(null, "Map", MapIcon)}
              {PANELS.map(([k, l, I]) => dockButton(k, l, I))}
            </div>
          </nav>

          <div className="mobile-topbar-enter absolute left-3 right-3 top-[max(12px,env(safe-area-inset-top))] z-[45] flex items-center gap-2 md:left-[84px] md:right-auto md:top-4 md:block md:w-[360px]">
            <div className="min-w-0 flex-1 md:w-[360px]">
              <SearchBar markers={markers} templates={templates} near={() => map.current!.center()} onMarker={(m) => openById(m.id)}
                onPlace={(p) => (form ? (setForm({ ...form, autoPlace: false, value: { ...form.value, lat: p.lat, lng: p.lng, placeName: p.name, address: p.address } }), map.current?.flyTo(p)) : startCreate(p, p))} />
            </div>
            <button type="button" className="mobile-add-button md:hidden" onClick={newAtCenter} aria-label="Create marker" title="Create marker"><Plus size={23} strokeWidth={2.6} /></button>
          </div>

          <div className="mobile-filter-enter pointer-events-none absolute left-3 right-3 top-[calc(max(12px,env(safe-area-inset-top))+58px)] z-20 flex flex-col items-start gap-2 md:left-[456px] md:right-4 md:top-5">
            <div className="pointer-events-auto flex max-w-full gap-1.5 overflow-x-auto p-0.5">
              <button className={`mobile-glass-chip float flex h-10 shrink-0 items-center gap-1.5 px-3 text-sm font-bold ${filtering ? "!bg-signal !text-ink" : ""}`} onClick={() => setFilterOpen(!filterOpen)} aria-expanded={filterOpen} aria-label="Filters">
                <SlidersHorizontal size={17} />
                {when !== "any" && <span>{when === "today" ? "Today" : "7 days"}</span>}
                {status !== "all" && <span className="capitalize">{status}</span>}
              </button>
              {categories.map((c) => {
                const off = hidden.includes(c.key);
                return (
                  <button key={c.key} aria-pressed={!off} aria-label={`Show ${c.name}`} title={c.name} onClick={() => setHidden(off ? hidden.filter((k) => k !== c.key) : [...hidden, c.key])}
                    className={`mobile-category-chip grid size-10 shrink-0 place-items-center rounded-xl shadow-md ${off ? "bg-white/85 text-slate-400" : "text-white"}`} style={off ? undefined : { background: c.color }}>
                    <Icon name={c.icon} />
                  </button>
                );
              })}
            </div>
            {filterOpen && (
              <div className="mobile-glass-popover float pointer-events-auto w-64 space-y-3 p-3">
                {([["When", when, setWhen, [["any", "Any time"], ["today", "Today"], ["week", "7 days"]]], ["Status", status, setStatus, [["all", "All"], ["open", "Open"], ["overdue", "Overdue"], ["completed", "Completed"], ["cancelled", "Cancelled"]]]] as const).map(([label, value, set, options]) => (
                  <div key={label}>
                    <p className="label">{label}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {options.map(([v, text]) => <button key={v} aria-pressed={value === v} onClick={() => set(v)} className={`rounded-md px-2.5 py-1 text-sm font-semibold ${value === v ? "bg-white text-ink" : "bg-white/10"}`}>{text}</button>)}
                    </div>
                  </div>
                ))}
                <div className="flex gap-2">
                  <button className="btn flex-1 !py-1.5 bg-white/10" onClick={() => { setWhen("any"); setStatus("all"); setHidden([]); }}>Reset</button>
                  <button className="btn-primary flex-1 !py-1.5" onClick={() => setFilterOpen(false)}>Done</button>
                </div>
              </div>
            )}
            {offline && <p className="mobile-glass-toast float pointer-events-auto flex items-center gap-2 px-3 py-1.5 text-sm font-semibold"><WifiOff size={15} /> Offline · saved copy</p>}
          </div>

          {panel && !busy && (
            <aside aria-label={panelTitle} className="mobile-glass-panel ui-panel-enter float absolute inset-x-3 bottom-[calc(78px+env(safe-area-inset-bottom))] z-40 flex max-h-[62dvh] flex-col rounded-[28px] md:bottom-4 md:left-[84px] md:right-auto md:top-[76px] md:mb-0 md:max-h-none md:w-[360px] md:rounded-xl">
              <header className="flex items-center border-b border-white/10 py-1 pl-4 pr-1">
                <h2 className="font-display text-2xl font-bold uppercase">{panelTitle}</h2>
                <button className="tool ml-auto !size-10" onClick={() => setPanel(null)} aria-label="Close panel"><X size={18} /></button>
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {panel === "agenda" && <Agenda {...listProps} />}
                {panel === "list" && <MarkerList {...listProps} onBulk={bulk} />}
                {panel === "templates" && (
                  <Templates templates={templates}
                    onSave={async (t) => { try { await api("/api/templates", "POST", t); await refresh(); return true; } catch (e) { say((e as Error).message); return false; } }}
                    onDelete={async (key) => { try { await api(`/api/templates?key=${key}`, "DELETE"); await refresh(); } catch (e) { say((e as Error).message); } }} />
                )}
                {panel === "settings" && (
                  <Settings user={user} prefs={prefs} setPrefs={setPrefs} notice={say} onDeleted={signedOut}
                    onChanged={async () => { const d = await refresh(); if (d) map.current?.fit(d.markers); }}
                    onLogout={async () => {
                      if (!confirm("This clears the map saved in this browser. Export a backup first if you need to keep it.")) return;
                      try { await api("/api/auth", "DELETE"); signedOut(); } catch (e) { say((e as Error).message); }
                    }} />
                )}
              </div>
            </aside>
          )}

          {!busy && (
            <div className={`mobile-map-actions ui-actions-enter absolute bottom-[calc(88px+env(safe-area-inset-bottom))] right-3 z-20 flex flex-col items-end gap-2 md:bottom-10 md:right-4 ${selected || panel ? "max-md:hidden" : ""}`}>
              <div className="mobile-glass-tool-stack float flex flex-col p-0.5">
                <button className="tool" onClick={() => startWatching(true)} aria-label="Go to my location" title="My location"><LocateFixed size={19} /></button>
                <button className="tool" onClick={() => map.current?.fit(visible)} aria-label="Show all markers" title="Show all markers"><Maximize size={18} /></button>
                <button className="tool max-md:!hidden" onClick={() => map.current?.zoomBy(1)} aria-label="Zoom in"><Plus size={19} /></button>
                <button className="tool max-md:!hidden" onClick={() => map.current?.zoomBy(-1)} aria-label="Zoom out"><Minus size={19} /></button>
              </div>
              <button className="mobile-marker-cta flex h-14 items-center gap-2 rounded-2xl bg-signal px-4 font-display text-xl font-bold uppercase text-ink shadow-xl hover:bg-[#ff7456]" onClick={newAtCenter} title="New marker (N). Or right-click / long-press the map.">
                <Plus size={24} strokeWidth={3} /> Marker
              </button>
            </div>
          )}

          {selected && !busy && (
            <div ref={card} className={`info-card ui-panel-enter ${panel ? "max-md:hidden" : ""}`}>
              <InfoCard marker={selected} template={findTemplate(selected.templateKey, templates)} me={me} h24={prefs.h24}
                onClose={() => setSelectedId(null)} onEdit={() => edit(selected)} onDelete={() => remove(selected)} onDuplicate={() => duplicate(selected)}
                onMove={() => { setMoving({ id: selected.id, lat: selected.lat, lng: selected.lng }); setSelectedId(null); setPanel(null); }}
                onComplete={() => complete(selected)} onCancel={() => patch(selected.id, { status: selected.status === "cancelled" ? "open" : "cancelled" })} />
            </div>
          )}

          {form && (
            <div className={`mobile-glass-sheet ui-panel-enter absolute inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-50 flex ${formExpanded ? "max-h-[82dvh]" : "max-h-[36dvh]"} flex-col overflow-hidden rounded-[28px] shadow-[0_18px_60px_rgba(0,0,0,.42)] md:inset-x-auto md:bottom-4 md:right-4 md:top-4 md:max-h-none md:w-[400px] md:rounded-xl`}>
              <MarkerForm value={form.value} editing={!!form.id} templates={templates} locating={locating} saving={saving} h24={prefs.h24} mobileExpanded={formExpanded} onToggleMobileExpanded={() => setFormExpanded((expanded) => !expanded)}
                onChange={(p) => setForm((f) => f && { ...f, autoPlace: p.placeName !== undefined ? false : f.autoPlace, value: { ...f.value, ...p } })}
                onUseMyLocation={useMyLocation} onSave={save} onClose={() => { setForm(null); setFormExpanded(false); if (form.id) setSelectedId(form.id); }} />
            </div>
          )}

          {moving && (
            <div className="mobile-glass-toast ui-panel-enter float absolute bottom-[calc(88px+env(safe-area-inset-bottom))] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap p-2 pl-4 md:bottom-8">
              <span className="text-sm font-semibold">Drag or tap to move</span>
              <button className="btn !py-2 bg-white/10" onClick={() => { setSelectedId(moving.id); setMoving(null); }}><X size={16} /><span className="sr-only">Cancel move</span></button>
              <button className="btn-primary !py-2" onClick={confirmMove}><Check size={16} /> Confirm</button>
            </div>
          )}
        </>
      )}

      {toast && (
        <div role="status" className="mobile-glass-toast ui-panel-enter float absolute left-1/2 top-[calc(max(12px,env(safe-area-inset-top))+108px)] z-[60] flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3 px-4 py-2.5 text-sm font-semibold md:top-[76px]">
          {toast.text}
          {toast.action && <button className="font-bold uppercase text-signal" onClick={() => { toast.run?.(); setToast(null); }}>{toast.action}</button>}
        </div>
      )}

      {user === null && (
        <AuthDialog onDone={async (u) => {
          setUser(u);
          fitPending.current = true;
          await refresh();
        }} />
      )}
      <h1 className="sr-only">Gamepoint personal map</h1>
    </main>
  );
}
