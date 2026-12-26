import type { Template } from "./types";

// Adding a built-in template is a data change only: the form, card and search adapt to it.
export const BUILTIN_TEMPLATES: Template[] = [
  {
    key: "meeting", name: "Meeting", icon: "briefcase", color: "#4f63f6", dateLabel: "Date",
    fields: [
      { key: "title", label: "Title", type: "text", role: "title" },
      { key: "people", label: "With", type: "person", role: "person" },
      { key: "building", label: "Building", type: "text", role: "building" },
      { key: "room", label: "Room", type: "text", role: "room" },
      { key: "subject", label: "Subject", type: "text", role: "subject" },
      { key: "notes", label: "Notes", type: "longtext" },
    ],
  },
  {
    key: "appointment", name: "Appointment", icon: "calendar", color: "#0b9c97", dateLabel: "Date",
    fields: [
      { key: "kind", label: "Type", type: "text", role: "kind" },
      { key: "who", label: "With", type: "person", role: "person" },
      { key: "department", label: "Department", type: "text", role: "department" },
      { key: "instructions", label: "Instructions", type: "longtext" },
    ],
  },
  {
    key: "task", name: "Task", icon: "check", color: "#e08600", dateLabel: "Deadline",
    fields: [
      { key: "title", label: "Task", type: "text", role: "title" },
      { key: "description", label: "Description", type: "longtext" },
      { key: "priority", label: "Priority", type: "priority" },
      { key: "notes", label: "Notes", type: "longtext" },
    ],
  },
  {
    key: "event", name: "Event", icon: "users", color: "#d6338a", dateLabel: "Date",
    fields: [
      { key: "title", label: "Event", type: "text", role: "title" },
      { key: "participants", label: "Participants", type: "person", role: "person" },
      { key: "description", label: "Description", type: "longtext" },
    ],
  },
  {
    key: "note", name: "Note", icon: "note", color: "#8250df", dateLabel: "Date",
    fields: [
      { key: "title", label: "Title", type: "text", role: "title" },
      { key: "info", label: "Note", type: "longtext" },
    ],
  },
  {
    key: "custom", name: "Custom", icon: "star", color: "#1f9254", dateLabel: "Date",
    fields: [
      { key: "kind", label: "Category", type: "text", role: "kind" },
      { key: "title", label: "Title", type: "text", role: "title" },
      { key: "description", label: "Description", type: "longtext" },
    ],
  },
];

export const COLORS = ["#4f63f6", "#0b9c97", "#e08600", "#d6338a", "#8250df", "#1f9254", "#e5484d", "#2383c4", "#8a6a4a", "#475569"];

export function findTemplate(key: string, custom: Template[]): Template {
  return (
    custom.find((t) => t.key === key) ??
    BUILTIN_TEMPLATES.find((t) => t.key === key) ??
    BUILTIN_TEMPLATES[BUILTIN_TEMPLATES.length - 1]
  );
}
