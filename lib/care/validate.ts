import { sections } from "../../app/data";
import { shiftValidation, validDate } from "../../app/care-calendar";

export type EntryData = Record<string, string>;
const MAX_VALUE = 10000;
const MAX_TITLE = 500;
const validTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export const isSection = (value: unknown): value is string => typeof value === "string" && sections.some(s => s.id === value);

// Check an entry against its section's fields. Unknown keys are dropped, so a
// client can't store arbitrary data; known fields are checked by type.
export function validateEntry(sectionId: string, input: unknown): { ok: true; data: EntryData } | { ok: false; error: string } {
  const section = sections.find(s => s.id === sectionId);
  if (!section) return { ok: false, error: "Unknown section." };
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "Invalid entry." };
  const source = input as Record<string, unknown>;
  const data: EntryData = {};
  for (const field of section.fields) {
    const value = source[field.key];
    if (value === undefined || value === null || value === "") continue;
    if (typeof value !== "string" || value.length > MAX_VALUE) return { ok: false, error: `Invalid ${field.label.toLowerCase()}.` };
    if (field.type === "select" && field.options && !field.options.includes(value)) return { ok: false, error: `Choose a listed option for ${field.label.toLowerCase()}.` };
    if (field.type === "date" && !validDate(value)) return { ok: false, error: `Enter a valid date for ${field.label.toLowerCase()}.` };
    if (field.type === "time" && !validTime(value)) return { ok: false, error: `Enter a valid time for ${field.label.toLowerCase()}.` };
    if (field.type === "number" && !(Number.isFinite(Number(value)) && Number(value) >= 0)) return { ok: false, error: `Enter a number for ${field.label.toLowerCase()}.` };
    data[field.key] = value;
  }
  if (!data.title?.trim()) return { ok: false, error: "A title is required." };
  if (data.title.length > MAX_TITLE) return { ok: false, error: "The title is too long." };
  if (section.id === "schedules") {
    const invalid = shiftValidation({ id: "", ...data } as { id: string; title: string; [key: string]: string });
    if (invalid) return { ok: false, error: invalid };
  }
  return { ok: true, data };
}
