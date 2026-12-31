import type { Entry } from "../../../app/data";
import { occurrence, shiftDay, shiftValidation, timezone, validDate } from "../../../app/care-calendar";

export type CalendarScope = { householdId: string; connectionId: string };
export type GoogleShiftEvent = {
  id: string;
  summary: "Care coverage";
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  visibility: "private";
  status: "confirmed" | "tentative";
  extendedProperties: { private: { fchEvent: string } };
};
export type ProjectedShift = CalendarScope & { occurrenceDate: string; event: GoogleShiftEvent; fingerprint: string };
export type EventMapping = CalendarScope & { occurrenceDate: string; eventId: string; fingerprint: string; etag: string };
export type SyncAction =
  | { kind: "create"; desired: ProjectedShift }
  | { kind: "update"; desired: ProjectedShift; mapping: EventMapping }
  | { kind: "delete"; mapping: EventMapping };

const str = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 256;
export function validateScope(scope: CalendarScope) {
  if (!str(scope.householdId) || !str(scope.connectionId)) throw new Error("Invalid calendar scope");
}
async function digest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}
function validateWindow(from: string, days: number) {
  if (!validDate(from) || !Number.isInteger(days) || days < 1 || days > 60) throw new Error("Invalid projection window");
}
function validateEventScope(event: GoogleShiftEvent) {
  if (!/^fch[0-9a-f]{64}$/.test(event.id) || event.extendedProperties.private.fchEvent !== event.id) throw new Error("Invalid event identity");
}

/** Rows must come from a complete, authorized household schedule read. No external I/O. */
export async function projectShifts(scope: CalendarScope, rows: readonly Entry[], from: string, days = 60): Promise<ProjectedShift[]> {
  validateScope(scope);
  validateWindow(from, days);
  const rowIds = new Set<string>();
  const result: ProjectedShift[] = [];
  for (const row of rows) {
    if (!str(row.id) || rowIds.has(row.id)) throw new Error("Invalid or duplicate shift");
    rowIds.add(row.id);
    if (row.status === "Cancelled") continue;
    if (!row.date && !row.start && !row.end) continue; // unscheduled
    if (shiftValidation(row)) throw new Error("Invalid scheduled shift");
    for (let i = -1; i < days; i++) {
      const date = shiftDay(from, i);
      const item = occurrence(row, date);
      if (!item || (i < 0 && (item.endDate !== from || row.end === "00:00"))) continue;
      // Stable, opaque, provider-valid ID: letters a-v and digits 0-9 only.
      const id = "fch" + await digest(JSON.stringify([scope.householdId, scope.connectionId, row.id, date]));
      const event: GoogleShiftEvent = {
        id,
        summary: "Care coverage",
        start: { dateTime: item.start.toISOString(), timeZone: timezone },
        end: { dateTime: item.end.toISOString(), timeZone: timezone },
        visibility: "private",
        status: row.status === "Needs confirmation" ? "tentative" : "confirmed",
        extendedProperties: { private: { fchEvent: id } },
      };
      result.push({ ...scope, occurrenceDate: date, event, fingerprint: await digest(JSON.stringify(event)) });
    }
  }
  return result.sort((a,b) => a.event.start.dateTime.localeCompare(b.event.start.dateTime) || a.event.id.localeCompare(b.event.id));
}

/** Plan only; requires a complete snapshot and verified persisted mappings. Never sweep unrelated/history events. */
export function planSync(scope: CalendarScope, desired: readonly ProjectedShift[], mappings: readonly EventMapping[], from: string, days = 60): SyncAction[] {
  validateScope(scope);
  validateWindow(from, days);
  const last = shiftDay(from, days - 1), first = shiftDay(from, -1);
  const old = new Map<string, EventMapping>();
  for (const mapping of mappings) {
    if (mapping.householdId !== scope.householdId || mapping.connectionId !== scope.connectionId ||
        !/^fch[0-9a-f]{64}$/.test(mapping.eventId) || !validDate(mapping.occurrenceDate) ||
        !str(mapping.fingerprint) || !str(mapping.etag) || old.has(mapping.eventId)) throw new Error("Invalid calendar mapping");
    old.set(mapping.eventId, mapping);
  }
  const seen = new Set<string>(), actions: SyncAction[] = [];
  for (const item of desired) {
    validateEventScope(item.event);
    const id = item.event.id;
    if (item.householdId !== scope.householdId || item.connectionId !== scope.connectionId || !validDate(item.occurrenceDate) || item.occurrenceDate < first || item.occurrenceDate > last || seen.has(id)) throw new Error("Invalid desired occurrence");
    seen.add(id);
    const mapping = old.get(id);
    if (!mapping) actions.push({kind:"create", desired:item});
    else if (mapping.occurrenceDate !== item.occurrenceDate) throw new Error("Occurrence mapping mismatch");
    else if (mapping.fingerprint !== item.fingerprint) actions.push({kind:"update", desired:item, mapping});
  }
  // The preceding day may contain past, non-overnight events; never sweep it.
  for (const mapping of old.values()) {
    if (mapping.occurrenceDate >= from && mapping.occurrenceDate <= last && !seen.has(mapping.eventId)) actions.push({kind:"delete", mapping});
  }
  return actions;
}
