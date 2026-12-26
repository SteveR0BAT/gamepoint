"use client";

import { useEffect, useRef } from "react";
import { describe, titleOf } from "@/lib/describe";
import { distanceMeters, type LatLng } from "@/lib/geo";
import { findTemplate } from "@/lib/templates";
import { effectiveDate, isoDate, addDays, pad, parseDate } from "@/lib/time";
import type { Marker, Reminder, Template } from "@/lib/types";

export function reminderLabel(r: Reminder) {
  if (r.kind === "arrive") return "On arrival";
  if (r.kind === "leave") return "On leaving";
  if (r.minutes === 0) return "At start";
  if (r.minutes % 1440 === 0) return `${r.minutes / 1440} day before`;
  if (r.minutes % 60 === 0) return `${r.minutes / 60} h before`;
  return `${r.minutes} min before`;
}

const FIRED = "gamepoint.fired";

async function notify(title: string, body: string, tag: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const options = { body, tag, icon: (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/icon.svg" };
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) await reg.showNotification(title, options);
  else new Notification(title, options);
}

/** Time and arrive/leave reminders. They run while the app is open (foreground or background tab). */
export function useReminders(markers: Marker[], templates: Template[], me: LatLng | null, enabled: boolean, h24: boolean, onAlert: (id: string, title: string) => void) {
  const alert = useRef(onAlert);
  useEffect(() => void (alert.current = onAlert));
  const inside = useRef(new Map<string, boolean>());

  useEffect(() => {
    if (!enabled) return;
    const fire = (m: Marker, key: string, prefix: string) => {
      let fired: string[] = [];
      try { fired = JSON.parse(localStorage.getItem(FIRED) ?? "[]"); } catch {}
      if (fired.includes(key)) return;
      localStorage.setItem(FIRED, JSON.stringify([...fired.slice(-300), key]));
      const t = findTemplate(m.templateKey, templates);
      const title = `${prefix}${titleOf(m, t)}`;
      alert.current(m.id, title);
      notify(title, describe(m, t, h24), key).catch(() => {});
    };
    const check = () => {
      const now = Date.now();
      for (const m of markers) {
        const date = effectiveDate(m);
        if (m.status !== "open" || !date) continue;
        const start = parseDate(date, m.time || "09:00").getTime();
        for (const r of m.reminders) {
          if (r.kind === "before" && now >= start - r.minutes * 60_000 && now < start + 3600_000)
            fire(m, `${m.id}|${date}|${m.time}|${r.minutes}`, "");
        }
      }
    };
    check();
    const timer = setInterval(check, 15_000);

    if (me) {
      for (const m of markers) {
        if (m.status !== "open") continue;
        for (const r of m.reminders) {
          if (r.kind === "before") continue;
          const key = `${m.id}|${r.kind}`;
          const d = distanceMeters(me, m);
          const was = inside.current.get(key);
          // Hysteresis avoids repeated alerts from GPS jitter at the edge.
          const is = was ? d < 220 : d < 150;
          inside.current.set(key, is);
          if (was !== undefined && was !== is && is === (r.kind === "arrive"))
            fire(m, `${key}|${isoDate(new Date())}`, r.kind === "arrive" ? "Arrived: " : "Leaving: ");
        }
      }
    }
    return () => clearInterval(timer);
  }, [markers, templates, me, enabled, h24]);
}

/** A calendar file lets the device's own calendar remind the user even when this app is closed. */
export function downloadIcs(m: Marker, t: Template) {
  const date = effectiveDate(m);
  if (!date) return;
  const d = date.replaceAll("-", "");
  const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  const end = new Date(parseDate(date, m.time).getTime() + 3600_000);
  const when = m.time
    ? [`DTSTART:${d}T${m.time.replace(":", "")}00`, `DTEND:${isoDate(end).replaceAll("-", "")}T${pad(end.getHours())}${pad(end.getMinutes())}00`]
    : [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${isoDate(addDays(parseDate(date), 1)).replaceAll("-", "")}`];
  const alarms = m.reminders.flatMap((r) =>
    r.kind === "before" ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(titleOf(m, t))}`, `TRIGGER:-PT${r.minutes}M`, "END:VALARM"] : []);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Gamepoint//EN", "BEGIN:VEVENT",
    `UID:${m.id}@gamepoint`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    ...when,
    ...(m.recurrence !== "none" ? [`RRULE:FREQ=${m.recurrence.toUpperCase()}`] : []),
    `SUMMARY:${esc(titleOf(m, t))}`, `DESCRIPTION:${esc(describe(m, t))}`,
    `LOCATION:${esc([m.placeName, m.address].filter(Boolean).join(", "))}`, `GEO:${m.lat};${m.lng}`,
    ...alarms, "END:VEVENT", "END:VCALENDAR",
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
  a.download = "activity.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
