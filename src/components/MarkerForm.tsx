"use client";

import { useState } from "react";
import { Bell, ChevronDown, ChevronUp, LocateFixed, Plus, Trash2, X } from "lucide-react";
import { asText, describe, extras, markerLook } from "@/lib/describe";
import { BUILTIN_TEMPLATES, COLORS, findTemplate } from "@/lib/templates";
import type { FieldDef, FieldValue, MarkerInput, Recurrence, Reminder, Template } from "@/lib/types";
import { Icon, ICONS } from "./icons";
import { reminderLabel } from "./reminders";

type Props = {
  value: MarkerInput;
  editing: boolean;
  templates: Template[];
  locating: boolean;
  saving: boolean;
  h24: boolean;
  mobileExpanded: boolean;
  onToggleMobileExpanded: () => void;
  onChange: (patch: Partial<MarkerInput>) => void;
  onUseMyLocation: () => void;
  onSave: () => void;
  onClose: () => void;
};

const REMINDERS: Reminder[] = [
  { kind: "before", minutes: 0 }, { kind: "before", minutes: 30 }, { kind: "before", minutes: 60 },
  { kind: "before", minutes: 1440 }, { kind: "arrive" }, { kind: "leave" },
];
const same = (a: Reminder, b: Reminder) => a.kind === b.kind && (a.kind !== "before" || b.kind !== "before" || a.minutes === b.minutes);

function Field({ f, value, set }: { f: FieldDef; value: FieldValue | undefined; set: (v: FieldValue) => void }) {
  const id = `f-${f.key}`;
  const text = typeof value === "string" ? value : asText(value);
  if (f.type === "checkbox")
    return (
      <label className="col-span-2 flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="size-5 accent-[#ff5c39]" checked={value === true} onChange={(e) => set(e.target.checked)} /> {f.label}
      </label>
    );
  const wide = ["longtext", "multiselect", "priority", "url"].includes(f.type) || f.role === "title";
  let input: React.ReactNode;
  if (f.type === "longtext") input = <textarea id={id} rows={2} className="field resize-y" value={text} onChange={(e) => set(e.target.value)} />;
  else if (f.type === "priority" || f.type === "multiselect" || (f.type === "select" && (f.options?.length ?? 0) <= 4)) {
    const options = f.type === "priority" ? ["Low", "Medium", "High"] : (f.options ?? []);
    const chosen = Array.isArray(value) ? (value as string[]) : text ? [text] : [];
    input = (
      <div id={id} className="flex flex-wrap gap-1.5" role="group" aria-label={f.label}>
        {options.map((o) => {
          const on = chosen.includes(o);
          return (
            <button type="button" key={o} aria-pressed={on} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${on ? "bg-ink text-white" : "bg-slate-100"}`}
              onClick={() => set(f.type === "multiselect" ? (on ? chosen.filter((x) => x !== o) : [...chosen, o]) : on ? "" : o)}>{o}</button>
          );
        })}
      </div>
    );
  } else if (f.type === "select")
    input = (
      <select id={id} className="field" value={text} onChange={(e) => set(e.target.value)}>
        <option value="">—</option>
        {f.options?.map((o) => <option key={o}>{o}</option>)}
      </select>
    );
  else {
    const type = f.type === "date" || f.type === "time" || f.type === "number" || f.type === "url" ? f.type : "text";
    input = <input id={id} type={type} className="field" value={text} onChange={(e) => set(e.target.value)} />;
  }
  return (
    <div className={wide ? "col-span-2" : "col-span-2 sm:col-span-1"}>
      <label className="label" htmlFor={id}>{f.label}</label>
      {input}
    </div>
  );
}

export default function MarkerForm(p: Props) {
  const v = p.value;
  const t = findTemplate(v.templateKey, p.templates);
  const look = markerLook(v, t);
  const [more, setMore] = useState(v.reminders.length > 0 || v.recurrence !== "none");
  const setData = (key: string, value: FieldValue) => p.onChange({ data: { ...v.data, [key]: value } });
  const extra = extras(v);
  const primaryField = t.fields.find((f) => f.role === "title") ?? t.fields[0];
  const secondaryFields = t.fields.filter((f) => f !== primaryField);

  return (
    <form className="flex max-h-full min-h-0 flex-col bg-white text-ink" onSubmit={(e) => { e.preventDefault(); p.onSave(); }}>
      <header className="flex items-center gap-2 border-t-4 px-3 pb-1 pt-1.5 md:pt-2" style={{ borderColor: look.color }}>
        <h2 className="font-display text-xl font-bold uppercase md:text-2xl">{p.editing ? "Edit" : "New"} marker</h2>
        <button type="button" className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 md:hidden" onClick={p.onToggleMobileExpanded} aria-expanded={p.mobileExpanded}>
          {p.mobileExpanded ? "Less" : "Details"} {p.mobileExpanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
        <button type="button" className="grid size-9 place-items-center rounded-lg hover:bg-slate-100" onClick={p.onClose} aria-label="Cancel"><X size={20} /></button>
      </header>

      <div className="flex shrink-0 gap-1 overflow-x-auto px-3 py-2" role="radiogroup" aria-label="Template">
        {[...BUILTIN_TEMPLATES, ...p.templates].map((x) => {
          const on = x.key === v.templateKey;
          return (
            <button type="button" role="radio" aria-checked={on} key={x.key} onClick={() => p.onChange({ templateKey: x.key })}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold leading-tight md:w-[78px] md:flex-col md:gap-1 md:rounded-xl md:px-2 md:py-2 md:text-[11px] ${on ? "text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
              style={on ? { background: x.color } : undefined}>
              <Icon name={x.icon} size={18} />
              <span className="truncate whitespace-nowrap md:w-full md:whitespace-normal md:px-1 md:text-center">{x.name}</span>
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-2 md:pb-3">
        <div className="flex gap-2">
          <input className="field font-semibold" aria-label="Place name" placeholder={p.locating ? "Finding place…" : "Place name"} value={v.placeName} onChange={(e) => p.onChange({ placeName: e.target.value })} />
          <button type="button" className="btn-quiet !px-3" onClick={p.onUseMyLocation} aria-label="Use my current location" title="Use my current location"><LocateFixed size={18} /></button>
        </div>
        <p className={`mt-1 truncate text-xs text-slate-500 ${p.mobileExpanded ? "" : "hidden md:block"}`}>{v.address || `${v.lat.toFixed(5)}, ${v.lng.toFixed(5)}`} · drag the pin or tap the map to adjust</p>

        {primaryField && (
          <div className="mt-2">
            <Field f={primaryField} value={v.data[primaryField.key]} set={(x) => setData(primaryField.key, x)} />
          </div>
        )}

        <div className={p.mobileExpanded ? "block" : "hidden md:block"}>
          <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-slate-600">
            <input type="checkbox" className="size-4 accent-[#ff5c39]" checked={v.data._noIcon === true} onChange={(e)=>setData("_noIcon",e.target.checked)}/>
            Use the first two title letters as the marker
          </label>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div>
              <label className="label" htmlFor="m-date">{t.dateLabel}</label>
              <input id="m-date" type="date" className="field" value={v.date} onChange={(e) => p.onChange({ date: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="m-time">Time</label>
              <input id="m-time" type="time" className="field" value={v.time} onChange={(e) => p.onChange({ time: e.target.value })} />
            </div>
            {secondaryFields.map((f) => <Field key={`${t.key}-${f.key}`} f={f} value={v.data[f.key]} set={(x) => setData(f.key, x)} />)}

            {t.key === "custom" && (
              <div className="col-span-2 space-y-2">
                <div className="flex flex-wrap gap-1" role="group" aria-label="Icon">
                  {Object.keys(ICONS).map((n) => (
                    <button type="button" key={n} aria-label={n} aria-pressed={look.icon === n} onClick={() => setData("_icon", n)}
                      className={`grid size-8 place-items-center rounded-md ${look.icon === n ? "bg-ink text-white" : "bg-slate-100"}`}><Icon name={n} size={16} /></button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Color">
                  {COLORS.map((c) => (
                    <button type="button" key={c} aria-label={`Color ${c}`} aria-pressed={look.color === c} onClick={() => setData("_color", c)}
                      className={`size-7 rounded-full ${look.color === c ? "ring-2 ring-ink ring-offset-2" : ""}`} style={{ background: c }} />
                  ))}
                </div>
                {extra.map((e, i) => (
                  <div key={i} className="flex gap-1.5">
                    <input className="field !w-2/5" aria-label="Field name" placeholder="Field" value={e.label} onChange={(ev) => setData("_extra", extra.map((x, j) => j === i ? { ...x, label: ev.target.value } : x))} />
                    <input className="field" aria-label="Field value" placeholder="Value" value={e.value} onChange={(ev) => setData("_extra", extra.map((x, j) => j === i ? { ...x, value: ev.target.value } : x))} />
                    <button type="button" className="px-1 text-slate-400" aria-label="Remove field" onClick={() => setData("_extra", extra.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
                  </div>
                ))}
                <button type="button" className="btn-quiet !py-1.5" onClick={() => setData("_extra", [...extra, { label: "", value: "" }])}><Plus size={15} /> Field</button>
              </div>
            )}
          </div>

          <button type="button" className="mt-3 flex items-center gap-1.5 text-sm font-bold text-slate-600" onClick={() => setMore(!more)} aria-expanded={more}>
            <Bell size={15} /> Reminders & repeat
          </button>
          {more && (
            <div className="mt-2 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {REMINDERS.map((r) => {
                  const on = v.reminders.some((x) => same(x, r));
                  const needsDate = r.kind === "before" && !v.date;
                  return (
                    <button type="button" key={reminderLabel(r)} aria-pressed={on} disabled={needsDate && !on} title={needsDate ? "Set a date first" : undefined}
                      className={`rounded-md px-2.5 py-1.5 text-sm font-semibold ${on ? "bg-ink text-white" : "bg-slate-100"}`}
                      onClick={() => {
                        if (!on && typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => {});
                        p.onChange({ reminders: on ? v.reminders.filter((x) => !same(x, r)) : [...v.reminders, r] });
                      }}>{reminderLabel(r)}</button>
                  );
                })}
              </div>
              <select className="field" aria-label="Repeat" value={v.recurrence} onChange={(e) => p.onChange({ recurrence: e.target.value as Recurrence })}>
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
          )}
        </div>
      </div>

      <footer className="border-t border-slate-200 p-2.5 md:p-3">
        <p className={`mb-2 text-sm leading-snug text-slate-600 ${p.mobileExpanded ? "" : "hidden md:block"}`}>{describe(v, t, p.h24)}</p>
        <button className="btn-primary w-full !py-2 md:!py-2.5" disabled={p.saving}>{p.saving ? "Saving…" : p.editing ? "Save changes" : "Drop marker"}</button>
        <p className="mb-2 text-sm leading-snug text-slate-600">{describe(v, t, p.h24)}</p>
        <button className="btn-primary w-full" disabled={p.saving}>{p.saving ? "Saving…" : p.editing ? "Save changes" : "Drop marker"}</button>
      </footer>
    </form>
  );
}
