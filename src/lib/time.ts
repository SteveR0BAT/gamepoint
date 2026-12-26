import type { Marker, MarkerInput, Recurrence } from "./types";

export const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function parseDate(date: string, time = "00:00") {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = (time || "00:00").split(":").map(Number);
  return new Date(y, m - 1, d, h, min);
}

export function formatTime(time: string, h24 = false) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  if (h24) return `${pad(h)}:${pad(m)}`;
  return `${h % 12 || 12}${m ? `:${pad(m)}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

export function formatDay(date: string, now = new Date()) {
  if (!date) return "";
  if (date === isoDate(now)) return "today";
  if (date === isoDate(addDays(now, 1))) return "tomorrow";
  if (date === isoDate(addDays(now, -1))) return "yesterday";
  const d = parseDate(date);
  return d.toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

function step(start: Date, rec: Recurrence, n: number) {
  const d = new Date(start);
  if (rec === "daily") d.setDate(d.getDate() + n);
  if (rec === "weekly") d.setDate(d.getDate() + 7 * n);
  if (rec === "monthly" || rec === "yearly") {
    const months = rec === "monthly" ? n : 12 * n;
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + months);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  return d;
}

/** First occurrence on or after `from`, always counted from the stored anchor to avoid month drift. */
export function occurrenceFrom(date: string, rec: Recurrence, from: Date) {
  if (!date || rec === "none") return date;
  const start = parseDate(date);
  const fromDay = parseDate(isoDate(from));
  let d = start;
  for (let n = 1; d < fromDay && n < 20000; n++) d = step(start, rec, n);
  return isoDate(d);
}

/** The date to display: repeating non-tasks roll forward by themselves. */
export function effectiveDate(m: MarkerInput, now = new Date()) {
  return m.templateKey === "task" || m.status !== "open" ? m.date : occurrenceFrom(m.date, m.recurrence, now);
}

export type Phase = "upcoming" | "active" | "overdue" | "completed" | "cancelled" | "none";

export function phaseOf(m: Marker | MarkerInput, now = new Date()): Phase {
  if (m.status !== "open") return m.status;
  const date = effectiveDate(m, now);
  if (!date) return "none";
  const today = isoDate(now);
  if (!m.time) {
    if (date === today) return "active";
    if (date > today) return "upcoming";
  } else {
    const start = parseDate(date, m.time).getTime();
    if (now.getTime() < start) return "upcoming";
    if (now.getTime() < start + 3600_000) return "active";
  }
  return m.templateKey === "note" ? "none" : "overdue";
}

export const sortKey = (m: Marker, now = new Date()) => `${effectiveDate(m, now) || "9999"} ${m.time || "99"}`;
