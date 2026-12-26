import { asText, categoryName, extras, titleOf } from "@/lib/describe";
import type { Marker, Template } from "@/lib/types";

export const searchText = (m: Marker, t: Template) =>
  [titleOf(m, t), categoryName(m, t), m.placeName, m.address, m.date,
    ...Object.entries(m.data).filter(([k]) => !k.startsWith("_")).map(([, v]) => asText(v)),
    ...extras(m).map((e) => e.value)]
    .join(" ")
    .toLowerCase();
