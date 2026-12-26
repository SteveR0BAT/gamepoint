"use client";

import { useMemo, useState } from "react";
import { Check, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { categoryName, markerLook, titleOf } from "@/lib/describe";
import { distanceMeters, formatDistance, type LatLng } from "@/lib/geo";
import { BUILTIN_TEMPLATES, COLORS, findTemplate } from "@/lib/templates";
import { addDays, effectiveDate, formatDay, formatTime, isoDate, phaseOf, sortKey } from "@/lib/time";
import { FIELD_TYPES, type FieldDef, type FieldType, type Marker, type Template } from "@/lib/types";
import { Icon, ICONS } from "./icons";
import { searchText } from "./searchText";

type ListProps = {
  markers: Marker[];
  templates: Template[];
  me: LatLng | null;
  h24: boolean;
  selectedId: string | null;
  onOpen: (m: Marker) => void;
};

function Row({ m, templates, me, h24, selectedId, onOpen, showDay, check }: ListProps & { m: Marker; showDay?: boolean; check?: React.ReactNode }) {
  const t = findTemplate(m.templateKey, templates);
  const look = markerLook(m, t);
  const phase = phaseOf(m);
  const when = [showDay ? formatDay(effectiveDate(m)) : "", formatTime(m.time, h24)].filter(Boolean).join(" · ");
  return (
    <li className={`flex items-center gap-2 rounded-lg px-2 ${selectedId === m.id ? "bg-white/15" : "hover:bg-white/8"}`}>
      {check}
      <button className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left" onClick={() => onOpen(m)}>
        <span className="grid size-10 shrink-0 place-items-center rounded-lg" style={{ background: look.color }}><Icon name={look.icon} /></span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-display text-lg font-semibold uppercase leading-tight ${phase === "completed" || phase === "cancelled" ? "text-slate-500 line-through" : ""}`}>{titleOf(m, t)}</span>
          <span className="block truncate text-xs text-slate-400">
            {phase === "overdue" && <b className="text-red-400">Overdue · </b>}
            {[when, m.placeName || categoryName(m, t)].filter(Boolean).join(" · ")}
          </span>
        </span>
        {me && <span className="shrink-0 font-display text-sm text-slate-400">{formatDistance(distanceMeters(me, m))}</span>}
      </button>
    </li>
  );
}

const empty = (text: string) => <p className="px-2 py-10 text-center text-sm text-slate-500">{text}</p>;

export function Agenda(p: ListProps) {
  const groups = useMemo(() => {
    const now = new Date();
    const today = isoDate(now);
    const out = new Map<string, Marker[]>();
    for (const m of [...p.markers].sort((a, b) => sortKey(a).localeCompare(sortKey(b)))) {
      const date = effectiveDate(m);
      if (!date || m.status !== "open") continue;
      const phase = phaseOf(m);
      if (date < today && phase !== "overdue") continue;
      const label = phase === "overdue" && date < today ? "Overdue" : date === today ? "Today" : date === isoDate(addDays(now, 1)) ? "Tomorrow" : formatDay(date);
      out.set(label, [...(out.get(label) ?? []), m]);
    }
    return [...out];
  }, [p.markers]);
  if (!groups.length) return empty("Nothing scheduled");
  return (
    <>
      {groups.map(([label, list]) => (
        <section key={label} className="mb-3">
          <h3 className={`px-2 pb-1 text-xs font-bold uppercase tracking-widest ${label === "Overdue" ? "text-red-400" : "text-signal"}`}>{label}</h3>
          <ul>{list.map((m) => <Row key={m.id} {...p} m={m} showDay={label === "Overdue"} />)}</ul>
        </section>
      ))}
    </>
  );
}

export function MarkerList(p: ListProps & { onBulk: (ids: string[], action: "complete" | "delete") => void }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [sort, setSort] = useState("time");
  const [confirm, setConfirm] = useState(false);
  const list = p.markers
    .filter((m) => searchText(m, findTemplate(m.templateKey, p.templates)).includes(q.trim().toLowerCase()))
    .sort((a, b) =>
      sort === "near" && p.me ? distanceMeters(p.me, a) - distanceMeters(p.me, b)
      : sort === "new" ? b.createdAt.localeCompare(a.createdAt)
      : sortKey(a).localeCompare(sortKey(b)));
  const chosen = picked.filter((id) => list.some((m) => m.id === id));
  const bulk = (action: "complete" | "delete") => { p.onBulk(chosen, action); setPicked([]); setConfirm(false); };
  return (
    <>
      <div className="sticky -top-2 z-10 -mx-2 space-y-2 bg-ink px-2 pb-2 pt-2">
        <div className="flex gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-white/10 px-2">
            <Search size={15} className="text-slate-400" />
            <input className="h-9 w-full min-w-0 bg-transparent text-base outline-none md:text-sm" aria-label="Filter list" placeholder="Name, place, person" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <select aria-label="Sort" className="rounded-lg bg-white/10 px-2 text-sm [&>option]:text-ink" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="time">By date</option>
            <option value="new">Newest</option>
            {p.me && <option value="near">Nearest</option>}
          </select>
        </div>
        {list.length > 0 && (
          <div className="flex min-h-9 items-center gap-2 px-2 text-sm">
            <input type="checkbox" className="size-4 accent-[#ff5c39]" aria-label="Select all" checked={chosen.length === list.length} onChange={(e) => setPicked(e.target.checked ? list.map((m) => m.id) : [])} />
            <span className="text-slate-400">{chosen.length ? `${chosen.length} selected` : `${list.length} markers`}</span>
            {chosen.length > 0 && (
              <span className="ml-auto flex gap-1">
                <button className="btn !px-2.5 !py-1.5 bg-white/10" onClick={() => bulk("complete")}><Check size={15} /> Done</button>
                <button className="btn !px-2.5 !py-1.5 bg-red-600" onClick={() => (confirm ? bulk("delete") : setConfirm(true))} onBlur={() => setConfirm(false)}>
                  <Trash2 size={15} /> {confirm ? "Confirm" : "Delete"}
                </button>
              </span>
            )}
          </div>
        )}
      </div>
      {list.length ? (
        <ul>
          {list.map((m) => (
            <Row key={m.id} {...p} m={m} showDay check={
              <input type="checkbox" className="size-4 shrink-0 accent-[#ff5c39]" aria-label="Select marker" checked={picked.includes(m.id)}
                onChange={(e) => setPicked(e.target.checked ? [...picked, m.id] : picked.filter((x) => x !== m.id))} />
            } />
          ))}
        </ul>
      ) : empty("No markers")}
    </>
  );
}

const TYPE_NAMES: Record<FieldType, string> = {
  text: "Short text", longtext: "Long text", date: "Date", time: "Time", number: "Number", select: "Dropdown",
  multiselect: "Multiple choice", checkbox: "Checkbox", person: "Person", priority: "Priority", url: "Link",
};

type Draft = { key?: string; name: string; icon: string; color: string; fields: (FieldDef & { raw?: string })[] };

export function Templates({ templates, onSave, onDelete }: { templates: Template[]; onSave: (t: Draft) => Promise<boolean>; onDelete: (key: string) => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const field = (i: number, patch: Partial<Draft["fields"][number]>) =>
    setDraft((d) => d && { ...d, fields: d.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const uid = () => `f${Math.random().toString(36).slice(2, 8)}`;

  if (draft)
    return (
      <form className="space-y-3 px-1" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const fields = draft.fields.map(({ raw, ...f }) => ({ ...f, ...(raw !== undefined ? { options: raw.split(",").map((s) => s.trim()).filter(Boolean) } : {}) }));
        if (await onSave({ ...draft, fields })) setDraft(null);
        setBusy(false);
      }}>
        <div className="flex items-center gap-2">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg" style={{ background: draft.color }}><Icon name={draft.icon} /></span>
          <input className="field" required aria-label="Template name" placeholder="Template name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Icon">
          {Object.keys(ICONS).map((n) => <button type="button" key={n} aria-label={n} aria-pressed={draft.icon === n} onClick={() => setDraft({ ...draft, icon: n })} className={`grid size-8 place-items-center rounded-md ${draft.icon === n ? "bg-white text-ink" : "bg-white/10"}`}><Icon name={n} size={16} /></button>)}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Color">
          {COLORS.map((c) => <button type="button" key={c} aria-label={`Color ${c}`} aria-pressed={draft.color === c} onClick={() => setDraft({ ...draft, color: c })} className={`size-7 rounded-full ${draft.color === c ? "ring-2 ring-white ring-offset-2 ring-offset-ink" : ""}`} style={{ background: c }} />)}
        </div>
        <ul className="space-y-2">
          {draft.fields.map((f, i) => (
            <li key={f.key} className="space-y-1.5 rounded-lg bg-white/10 p-2">
              <div className="flex gap-1.5">
                <input className="field" required aria-label="Field label" placeholder="Field label" value={f.label} onChange={(e) => field(i, { label: e.target.value })} />
                <button type="button" aria-label="Remove field" className="tool !size-9 shrink-0" onClick={() => setDraft({ ...draft, fields: draft.fields.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
              </div>
              <div className="flex gap-1.5">
                <select className="field" aria-label="Field type" value={f.type} onChange={(e) => field(i, { type: e.target.value as FieldType, role: undefined })}>
                  {FIELD_TYPES.map((t) => <option key={t} value={t}>{TYPE_NAMES[t]}</option>)}
                </select>
                {f.type === "text" && (
                  <select className="field" aria-label="Used in summary as" value={f.role ?? ""} onChange={(e) => field(i, { role: (e.target.value || undefined) as FieldDef["role"] })}>
                    <option value="">Detail</option>
                    <option value="title">Title</option>
                    <option value="building">Building</option>
                    <option value="room">Room</option>
                    <option value="subject">Subject</option>
                  </select>
                )}
              </div>
              {(f.type === "select" || f.type === "multiselect") && (
                <input className="field" aria-label="Options, separated by commas" placeholder="Options, comma separated" value={f.raw ?? f.options?.join(", ") ?? ""} onChange={(e) => field(i, { raw: e.target.value })} />
              )}
            </li>
          ))}
        </ul>
        <button type="button" className="btn w-full bg-white/10" onClick={() => setDraft({ ...draft, fields: [...draft.fields, { key: uid(), label: "", type: "text" }] })}><Plus size={16} /> Field</button>
        <div className="flex gap-2">
          <button type="button" className="btn flex-1 bg-white/10" onClick={() => setDraft(null)}><X size={16} /> Cancel</button>
          <button className="btn-primary flex-1" disabled={busy}>Save template</button>
        </div>
      </form>
    );

  const row = (t: Template, actions?: React.ReactNode) => (
    <li key={t.key} className="flex items-center gap-3 rounded-lg px-2 py-2">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg" style={{ background: t.color }}><Icon name={t.icon} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{t.name}</span>
        <span className="block truncate text-xs text-slate-400">{t.fields.map((f) => f.label).join(", ")}</span>
      </span>
      {actions}
    </li>
  );
  return (
    <>
      <button className="btn-primary mb-2 w-full" onClick={() => setDraft({ name: "", icon: "inspect", color: COLORS[7], fields: [{ key: uid(), label: "Title", type: "text", role: "title" }] })}><Plus size={16} /> New template</button>
      <ul>
        {templates.map((t) => row(t,
          <>
            <button className="tool !size-9" aria-label={`Edit ${t.name}`} onClick={() => setDraft({ key: t.key, name: t.name, icon: t.icon, color: t.color, fields: t.fields })}><Pencil size={15} /></button>
            <button className={`tool !size-9 ${confirm === t.key ? "!bg-red-600 !text-white" : ""}`} aria-label={confirm === t.key ? `Confirm delete ${t.name}` : `Delete ${t.name}`} title={confirm === t.key ? "Click again to delete. Markers are kept." : "Delete"}
              onBlur={() => setConfirm("")} onClick={() => (confirm === t.key ? onDelete(t.key) : setConfirm(t.key))}><Trash2 size={15} /></button>
          </>,
        ))}
        {BUILTIN_TEMPLATES.map((t) => row(t))}
      </ul>
    </>
  );
}
