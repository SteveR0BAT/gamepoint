import { effectiveDate, formatDay, formatTime } from "./time";
import type { ExtraField, FieldRole, FieldValue, MarkerInput, Template } from "./types";

export function asText(v: FieldValue | undefined): string {
  if (typeof v === "string") return v.trim();
  if (Array.isArray(v)) return v.filter((x) => typeof x === "string").join(", ");
  return "";
}

export function byRole(m: MarkerInput, t: Template, role: FieldRole) {
  const f = t.fields.find((x) => x.role === role && asText(m.data[x.key]));
  return f ? asText(m.data[f.key]) : "";
}

export function extras(m: MarkerInput): ExtraField[] {
  const e = m.data._extra;
  return Array.isArray(e) ? (e as ExtraField[]).filter((x) => x && typeof x === "object") : [];
}

export function categoryName(m: MarkerInput, t: Template) {
  if (t.key === "custom") return byRole(m, t, "kind") || asText(m.data._category) || "Marker";
  return t.name;
}

export function markerLook(m: MarkerInput, t: Template) {
  return {
    icon: (t.key === "custom" && asText(m.data._icon)) || t.icon,
    color: (t.key === "custom" && asText(m.data._color)) || t.color,
    noIcon: m.data._noIcon === true,
  };
}

export function markerInitials(m: MarkerInput, t: Template) {
  const title = titleOf(m, t).replace(/\\s+/g, "");
  return Array.from(title).slice(0, 2).join("").toLocaleUpperCase();
}

const joinPeople = (s: string) => {
  const list = s.split(",").map((x) => x.trim()).filter(Boolean);
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : (list[0] ?? "");
};

export function titleOf(m: MarkerInput, t: Template) {
  const explicit = byRole(m, t, "title");
  if (explicit) return explicit;
  const place = byRole(m, t, "building") || m.placeName;
  const person = joinPeople(byRole(m, t, "person"));
  const at = place ? ` at ${place}` : "";
  if (t.key === "meeting") return person ? `Meet ${person}${at}` : `Meeting${at}`;
  if (t.key === "appointment") {
    const kind = byRole(m, t, "kind");
    const head = kind || "Appointment";
    return person ? `${head} with ${person}` : `${head}${at}`;
  }
  return `${categoryName(m, t)}${at}`;
}

/**
 * Builds one sentence purely from what the user supplied. Missing fields are
 * simply left out; nothing is guessed.
 */
export function describe(m: MarkerInput, t: Template, h24 = false): string {
  const person = joinPeople(byRole(m, t, "person"));
  const kind = byRole(m, t, "kind");
  const building = byRole(m, t, "building");
  const rawRoom = byRole(m, t, "room");
  const room = rawRoom && !/room|hall|lab|suite|auditorium/i.test(rawRoom) ? `room ${rawRoom}` : rawRoom;
  const department = byRole(m, t, "department");
  const subject = byRole(m, t, "subject");
  const place = building || m.placeName;

  const date = effectiveDate(m);
  const day = formatDay(date);
  const dayPhrase = !day ? "" : ["today", "tomorrow", "yesterday"].includes(day) ? ` ${day}` : ` on ${day}`;
  const timePhrase = m.time ? ` at ${formatTime(m.time, h24)}` : "";

  const spot = [department, place, room].filter(Boolean).join(", ");
  const where = !spot ? "" : m.time || (room && !place && !department) ? ` in ${spot}` : ` at ${spot}`;
  const withWho = person ? ` with ${person}` : "";
  const article = (w: string) => (/^[aeiou]/i.test(w) ? "an" : "a");

  let out: string;
  if (t.key === "meeting") out = `You have a meeting${withWho}${dayPhrase}${timePhrase}${where}.`;
  else if (t.key === "appointment") {
    const noun = !kind ? "appointment" : /appointment/i.test(kind) ? kind : `${kind} appointment`;
    out = `You have ${article(noun)} ${noun}${withWho}${dayPhrase}${timePhrase}${where}.`;
  } else if (t.key === "task") {
    const due = dayPhrase || timePhrase ? `, due${dayPhrase.replace(/^ on /, " ")}${timePhrase}` : "";
    const priority = asText(m.data.priority);
    out = `${spot ? `To do at ${spot}` : "To do"}${due}.${priority ? ` ${priority} priority.` : ""}`;
  } else if (t.key === "event") out = `You have an event${withWho}${dayPhrase}${timePhrase}${where}.`;
  else if (t.key === "note") out = `Note${spot ? ` for ${spot}` : ""}${dayPhrase}${timePhrase}.`;
  else out = `${categoryName(m, t)}${withWho}${dayPhrase}${timePhrase}${where}.`;

  if (subject) out += ` Subject: ${subject.replace(/\.$/, "")}.`;
  return out;
}
