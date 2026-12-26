"use client";

import { useEffect, useState } from "react";
import {
  Bell, CalendarPlus, Check, ChevronDown, ChevronUp, Copy, Move, Navigation, Pencil, RotateCcw, Trash2, X, Ban, Repeat,
} from "lucide-react";
import { asText, categoryName, describe, extras, markerInitials, markerLook, titleOf } from "@/lib/describe";
import { distanceMeters, formatDistance, type LatLng } from "@/lib/geo";
import { effectiveDate, formatDay, formatTime, phaseOf } from "@/lib/time";
import type { Marker, Template } from "@/lib/types";
import { MarkerGlyph } from "./icons";
import { downloadIcs, reminderLabel } from "./reminders";

type Props = {
  marker: Marker;
  template: Template;
  me: LatLng | null;
  h24: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMove: () => void;
  onComplete: () => void;
  onCancel: () => void;
};

const PHASE = {
  upcoming: ["Upcoming", "bg-sky-400/20 text-sky-200"],
  active: ["Active", "bg-emerald-400/20 text-emerald-200"],
  overdue: ["Overdue", "bg-red-500/30 text-red-200"],
  completed: ["Completed", "bg-emerald-400/20 text-emerald-200"],
  cancelled: ["Cancelled", "bg-white/10 text-slate-300"],
  none: ["", ""],
} as const;

export default function InfoCard(p: Props) {
  const { marker: m, template: t } = p;
  const [open, setOpen] = useState(false);
  const [nav, setNav] = useState(false);
  useEffect(() => { setOpen(false); setNav(false); }, [m.id]);
  const look = markerLook(m, t);
  const phase = phaseOf(m);
  const date = effectiveDate(m);

  const details = t.fields
    .filter((f) => f.role !== "title" && !(f.role === "kind" && t.key === "custom"))
    .map((f) => {
      const v = m.data[f.key];
      let value = v === true ? "Yes" : asText(v);
      if (f.type === "date" && value) value = formatDay(value);
      if (f.type === "time" && value) value = formatTime(value, p.h24);
      return { label: f.label, value, type: f.type };
    })
    .concat(extras(m).map((e) => ({ label: e.label, value: e.value, type: "text" as const })))
    .filter((d) => d.value);

  const q = `${m.lat},${m.lng}`;
  const navLinks = [
    ["Google Maps", `https://www.google.com/maps/dir/?api=1&destination=${q}`],
    ["Apple Maps", `https://maps.apple.com/?daddr=${q}`],
    ["Waze", `https://waze.com/ul?ll=${q}&navigate=yes`],
  ];
  const done = m.status === "completed";

  const Action = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => (
    <button className="tool" onClick={onClick} aria-label={label} title={label}>{children}</button>
  );

  return (
    <article className="mobile-glass-card overflow-hidden rounded-t-2xl bg-ink/97 text-white shadow-[0_14px_45px_rgb(8_12_22/0.45)] md:rounded-lg" aria-live="polite">
      <div className="h-1" style={{ background: look.color }} />
      <header className="flex items-center gap-2 border-b border-white/10 py-1 pl-4 pr-1">
        <h3 className="truncate font-display text-lg font-semibold uppercase tracking-wide text-slate-200">{categoryName(m, t)}</h3>
        {PHASE[phase][0] && <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${PHASE[phase][1]}`}>{PHASE[phase][0]}</span>}
        {p.me && <span className="ml-auto whitespace-nowrap font-display text-base text-slate-400">{formatDistance(distanceMeters(p.me, m))}</span>}
        <button className={`tool !size-9 ${p.me ? "" : "ml-auto"}`} onClick={p.onClose} aria-label="Close"><X size={18} /></button>
      </header>

      <div className="max-h-[42dvh] overflow-y-auto px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-md text-white" style={{ background: look.color }}><MarkerGlyph name={look.icon} label={markerInitials(m,t)} noIcon={look.noIcon} size={26} /></span>
          <h2 className={`min-w-0 break-words font-display text-[28px] font-bold uppercase leading-none ${done ? "line-through decoration-2" : ""}`}>{titleOf(m, t)}</h2>
        </div>
        <p className="mt-2.5 text-[17px] leading-snug text-slate-100">{describe(m, t, p.h24)}</p>

        {(date || m.recurrence !== "none" || m.reminders.length > 0) && (
          <ul className="mt-3 flex flex-wrap gap-1.5 text-[13px] font-semibold">
            {date && <li className="rounded bg-white/10 px-2 py-1">{formatDay(date).replace(/^./, (c) => c.toUpperCase())}{m.time && ` · ${formatTime(m.time, p.h24)}`}</li>}
            {m.recurrence !== "none" && <li className="flex items-center gap-1 rounded bg-white/10 px-2 py-1"><Repeat size={12} />{m.recurrence}</li>}
            {m.reminders.map((r, i) => <li key={i} className="flex items-center gap-1 rounded bg-white/10 px-2 py-1"><Bell size={12} />{reminderLabel(r)}</li>)}
          </ul>
        )}

        <button className="mt-2 flex items-center gap-1 text-sm font-semibold text-slate-400 hover:text-white md:hidden" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? <ChevronDown size={16} /> : <ChevronUp size={16} />} Details
        </button>

        <div className={`${open ? "block mobile-details-enter" : "hidden"} md:block`}>
          <dl className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-sm">
            {details.map((d, i) => (
              <div key={i} className="grid grid-cols-[88px_1fr] gap-2">
                <dt className="text-slate-400">{d.label}</dt>
                <dd className="whitespace-pre-wrap break-words">
                  {d.type === "url" && /^https?:\/\//i.test(d.value) ? <a href={d.value} target="_blank" rel="noreferrer" className="underline">{d.value}</a> : d.value}
                </dd>
              </div>
            ))}
            <div className="grid grid-cols-[88px_1fr] gap-2">
              <dt className="text-slate-400">Location</dt>
              <dd className="break-words">
                {m.placeName || `${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}`}
                {m.address && <span className="block text-slate-400">{m.address}</span>}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {nav && (
        <div className="flex gap-1.5 border-t border-white/10 px-3 py-2">
          {navLinks.map(([name, href]) => <a key={name} href={href} target="_blank" rel="noreferrer" className="btn flex-1 bg-white/10 !px-2 hover:bg-white/20">{name}</a>)}
        </div>
      )}

      <footer className="border-t border-white/10 p-2">
        <div className="flex gap-2">
          <button className="btn-primary flex-1" onClick={() => setNav(!nav)} aria-expanded={nav}><Navigation size={16} /> Navigate</button>
          <button className="btn flex-1 bg-white/10 hover:bg-white/20" onClick={p.onComplete}>
            {done ? <><RotateCcw size={16} /> Reopen</> : <><Check size={16} /> Done</>}
          </button>
        </div>
        <div className="mt-1 flex justify-between">
          <Action label="Edit" onClick={p.onEdit}><Pencil size={17} /></Action>
          <Action label="Move" onClick={p.onMove}><Move size={17} /></Action>
          <Action label="Duplicate" onClick={p.onDuplicate}><Copy size={17} /></Action>
          {date && <Action label="Add to device calendar" onClick={() => downloadIcs(m, t)}><CalendarPlus size={17} /></Action>}
          <Action label={m.status === "cancelled" ? "Restore" : "Cancel activity"} onClick={p.onCancel}>{m.status === "cancelled" ? <RotateCcw size={17} /> : <Ban size={17} />}</Action>
          <Action label="Delete" onClick={p.onDelete}><Trash2 size={17} /></Action>
        </div>
      </footer>
    </article>
  );
}
