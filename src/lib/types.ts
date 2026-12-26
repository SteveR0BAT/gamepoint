export const FIELD_TYPES = [
  "text", "longtext", "date", "time", "number", "select", "multiselect", "checkbox", "person", "priority", "url",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** A role tells the description generator how a field reads in a sentence. */
export type FieldRole = "title" | "kind" | "person" | "building" | "room" | "department" | "subject";

export type FieldDef = {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  role?: FieldRole;
};

export type ExtraField = { label: string; value: string };
export type FieldValue = string | string[] | boolean | ExtraField[];
export type FieldValues = Record<string, FieldValue>;

export type Reminder = { kind: "before"; minutes: number } | { kind: "arrive" } | { kind: "leave" };

export type Template = {
  key: string;
  name: string;
  icon: string;
  color: string;
  fields: FieldDef[];
  dateLabel: string;
  custom?: boolean;
};

export type Status = "open" | "completed" | "cancelled";
export type Recurrence = "none" | "daily" | "weekly" | "monthly" | "yearly";

export type MarkerInput = {
  templateKey: string;
  data: FieldValues;
  lat: number;
  lng: number;
  placeName: string;
  address: string;
  date: string;
  time: string;
  status: Status;
  recurrence: Recurrence;
  reminders: Reminder[];
};

export type Marker = MarkerInput & { id: string; createdAt: string; updatedAt: string };

export type User = { id: string; email: string | null; isGuest: boolean };
