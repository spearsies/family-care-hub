// Read-only record lookups for the planned Family Care Assistant.
// Nothing here calls an AI provider, and no route exposes it yet.
//
// Whoever calls a lookup (later, a model) chooses only the lookup name and the
// arguments declared below. The person and the household come from the server.
// Every lookup checks membership again, so a removed member loses access at once.
import { sectionById, type Entry } from "../../../app/data";
import { careToday, overlaps, shiftDay, shiftsBetween, shiftValidation, validDate, type Occurrence } from "../../../app/care-calendar";
import { done } from "../../../app/care-status";
import { requireMember, type Identity } from "../auth";

// Hours that need a caregiver every day, e.g. { start: "08:00", end: "20:00" }.
// The app does not store these, so the caller supplies them; without them the
// schedule check says coverage is unknown instead of guessing.
export type CoverageHours = { start: string; end: string };
export type LookupContext = {
  db: D1Database;
  who: Identity;
  householdId: string;
  today?: string;
  coverage?: CoverageHours[];
  // Free-text notes are the most sensitive field, so they are off by default.
  includeNotes?: boolean;
};
type Fields = Record<string, unknown>;
export type LookupResult =
  | ({ ok: true; lookup: string; today: string } & Fields)
  | { ok: false; error: "no_access" | "unknown_lookup" | "invalid_arguments" | "not_found"; message: string };

type Param =
  | { type: "integer"; min: number; max: number; description: string }
  | { type: "string"; maxLength: number; format?: "date"; description: string }
  | { type: "choice"; options: readonly string[]; description: string };
type Args = Record<string, string | number | undefined>;
type Lookup = {
  description: string;
  params: Record<string, Param>;
  required?: string[];
  sections: readonly string[];
  run: (rows: Row[], args: Args, ctx: Ready) => Fields | null;
};
type Row = { section: string; row: Entry };
type Ready = LookupContext & { today: string };

const MAX_ITEMS = 50;
const MAX_SHORT = 200;
const MAX_LONG = 2000;
const MAX_DAYS = 31;
const HOUSEHOLD_SECTIONS = ["schedules", "appointments", "tasks", "payments", "decisions", "facilities"] as const;

const clip = (value: string, max: number) => (value.length > max ? value.slice(0, max) + "…" : value);
const pick = (row: Entry, keys: string[]): Fields => Object.fromEntries(keys.filter(k => row[k]).map(k => [k, clip(row[k], MAX_SHORT)]));
const item = ({ section, row }: Row, keys: string[]): Fields => ({ id: row.id, section, ...pick(row, keys) });
const list = (items: Fields[]): Fields => ({ total: items.length, truncated: items.length > MAX_ITEMS, items: items.slice(0, MAX_ITEMS) });
const inSection = (rows: Row[], section: string) => rows.filter(r => r.section === section);
const byDate = (a: Row, b: Row) => (a.row.date || "9999").localeCompare(b.row.date || "9999") || a.row.id.localeCompare(b.row.id);

const shiftItem = (o: Occurrence): Fields => ({
  id: o.row.id, section: "schedules", title: clip(o.row.title, MAX_SHORT),
  date: o.date, start: o.row.start, endDate: o.endDate, end: o.row.end, ...pick(o.row, ["status", "owner"]),
});
const range = (args: Args, today: string) => {
  const from = (args.from as string | undefined) ?? today;
  const days = (args.days as number | undefined) ?? 7;
  return { from, days, to: shiftDay(from, days - 1) };
};

// Parts of the needed hours that no shift covers. Times are Phoenix time, which
// stays at UTC-07:00 all year, as in app/care-calendar.ts.
function coverageGaps(shifts: Occurrence[], hours: CoverageHours[], from: string, days: number): Fields[] {
  const at = (date: string, time: string) => {
    const [h, m] = time.split(":").map(Number);
    return Date.parse(date + "T00:00:00-07:00") + (h * 60 + m) * 60000;
  };
  const clock = (ms: number, date: string) => {
    const minutes = Math.round((ms - at(date, "00:00")) / 60000);
    return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
  };
  const gaps: Fields[] = [];
  for (let i = 0; i < days; i++) {
    const date = shiftDay(from, i);
    for (const need of hours) {
      const end = at(date, need.end);
      let covered = at(date, need.start);
      for (const s of shifts) {
        if (+s.end <= covered) continue;
        if (+s.start >= end || covered >= end) break;
        if (+s.start > covered) gaps.push({ date, start: clock(covered, date), end: clock(+s.start, date) });
        covered = +s.end;
      }
      if (covered < end) gaps.push({ date, start: clock(covered, date), end: need.end });
    }
  }
  return gaps;
}

const DAYS: Param = { type: "integer", min: 1, max: MAX_DAYS, description: "How many days to include. Default 7." };
const FROM: Param = { type: "string", maxLength: 10, format: "date", description: "First day, as YYYY-MM-DD. Default today." };

const LOOKUPS: Record<string, Lookup> = {
  upcoming: {
    description: "Shifts, appointments, tasks and payments dated in a range of days, soonest first. Leaves out finished and cancelled records. Unfinished records with no date are listed in noDate.",
    params: { from: FROM, days: DAYS },
    sections: ["schedules", "appointments", "tasks", "payments"],
    run(rows, args, { today }) {
      const { from, days, to } = range(args, today);
      const open = rows.filter(r => !done(r.row.status));
      const shifts = shiftsBetween(inSection(open, "schedules").map(r => r.row), from, days).map(o => ({ sort: o.date + (o.row.start || ""), out: shiftItem(o) }));
      const dated = open
        .filter(r => r.section !== "schedules" && r.row.date >= from && r.row.date <= to)
        .map(r => ({ sort: r.row.date + (r.row.time || "99"), out: item(r, ["title", "date", "time", "location", "status", "owner"]) }));
      return {
        from, to,
        ...list([...shifts, ...dated].sort((a, b) => a.sort.localeCompare(b.sort)).map(x => x.out)),
        noDate: list(open.filter(r => !r.row.date).map(r => item(r, ["title", "repeat", "status", "owner"]))),
      };
    },
  },
  schedule_check: {
    description: "Checks the caregiver schedule for unconfirmed shifts, overlapping shifts and hours with no caregiver. Reports shifts it could not place on the calendar.",
    params: { from: FROM, days: DAYS },
    sections: ["schedules"],
    run(rows, args, { today, coverage }) {
      const { from, days, to } = range(args, today);
      // A finished shift counts for days that have happened, not for days ahead.
      const shifts = shiftsBetween(rows.map(r => r.row), from, days).filter(o => o.row.status !== "Completed" || o.date <= today);
      const clashing = overlaps(shifts);
      const unplaced = rows.filter(({ row }) =>
        !done(row.status) && (!row.date || !!shiftValidation(row) || (!!row.repeat && !(row.repeatUntil && row.repeatUntil < from))));
      return {
        from, to, shiftCount: shifts.length,
        unconfirmed: list(shifts.filter(o => !o.row.status || o.row.status === "Needs confirmation").map(shiftItem)),
        overlapping: list(shifts.filter(o => clashing.has(o.key)).map(shiftItem)),
        coverageHours: coverage?.length ? coverage : null,
        gaps: coverage?.length ? list(coverageGaps(shifts, coverage, from, days)) : null,
        gapsNote: coverage?.length
          ? "Unconfirmed shifts count as cover here. Check the unconfirmed list too."
          : "This household has not said which hours need cover, so gaps are unknown.",
        // The app never turns written patterns such as "some Thursdays" into dates.
        notOnCalendar: list(unplaced.map(r => item(r, ["title", "date", "repeat", "status", "owner"]))),
      };
    },
  },
  open_items: {
    description: "Tasks and payments that are not finished, with overdue ones marked.",
    params: { kind: { type: "choice", options: ["tasks", "payments", "both"], description: "Which records to list. Default both." } },
    sections: ["tasks", "payments"],
    run(rows, args, { today }) {
      const kind = args.kind ?? "both";
      return list(rows
        .filter(r => (kind === "both" || r.section === kind) && !done(r.row.status))
        .sort(byDate)
        .map(r => ({ ...item(r, ["title", "date", "repeat", "status", "owner"]), overdue: !!r.row.date && r.row.date < today })));
    },
  },
  facilities: {
    description: "Care facility research: type, location, status, next follow-up, quoted cost, fees and availability.",
    params: { include: { type: "choice", options: ["active", "all"], description: "active leaves out facilities marked not a fit. Default active." } },
    sections: ["facilities"],
    run: (rows, args) => list(rows
      .filter(r => args.include === "all" || !done(r.row.status))
      .sort(byDate)
      .map(r => item(r, ["title", "type", "location", "status", "date", "cost", "fees", "availability"]))),
  },
  decisions: {
    description: "Family decisions: topic, status, point person and review date.",
    params: { include: { type: "choice", options: ["waiting", "all"], description: "waiting leaves out agreed and closed decisions. Default waiting." } },
    sections: ["decisions"],
    run: (rows, args) => list(rows
      .filter(r => args.include === "all" || !done(r.row.status))
      .sort(byDate)
      .map(r => item(r, ["title", "status", "owner", "date"]))),
  },
  find_records: {
    description: "Finds records by words in their title, including finished and cancelled ones. Every word must match.",
    params: { words: { type: "string", maxLength: 100, description: "One or more words from the title, such as a person's name." } },
    required: ["words"],
    sections: HOUSEHOLD_SECTIONS,
    run(rows, args) {
      const words = String(args.words).toLowerCase().split(/\s+/).filter(Boolean);
      return list(rows
        .filter(r => words.length > 0 && words.every(w => (r.row.title || "").toLowerCase().includes(w)))
        .sort(byDate)
        .map(r => item(r, ["title", "date", "cadence", "repeatUntil", "status", "owner"])));
    },
  },
  record_details: {
    description: "One record's saved fields, by the id another lookup returned. Fields that are filled in but held back are named in withheld.",
    params: { id: { type: "string", maxLength: 100, description: "The record id." } },
    required: ["id"],
    sections: HOUSEHOLD_SECTIONS,
    run(rows, args, { includeNotes }) {
      const found = rows.find(r => r.row.id === args.id);
      const section = found && sectionById(found.section);
      if (!found || !section) return null;
      const fields: Record<string, string> = {};
      const withheld: string[] = [];
      for (const field of section.fields) {
        const value = found.row[field.key];
        if (!value) continue;
        const heldBack = ["amount", "phone", "email", "website"].includes(field.key) || (field.type === "textarea" && !includeNotes);
        if (heldBack) withheld.push(field.label);
        else fields[field.key] = clip(value, MAX_LONG);
      }
      return { id: found.row.id, section: found.section, fields, withheld };
    },
  },
};

const isLookup = (name: string) => Object.hasOwn(LOOKUPS, name);

// Accept only declared arguments of the declared type. Null means "not given".
function readArgs(lookup: Lookup, input: unknown): Args | string {
  const given = input ?? {};
  if (typeof given !== "object" || Array.isArray(given)) return "Arguments must be an object.";
  const args: Args = {};
  for (const [key, value] of Object.entries(given)) {
    if (!Object.hasOwn(lookup.params, key)) return "There is an argument this lookup does not take.";
    if (value === null || value === undefined) continue;
    const param = lookup.params[key];
    if (param.type === "integer") {
      if (typeof value !== "number" || !Number.isInteger(value) || value < param.min || value > param.max) return `${key} must be a whole number from ${param.min} to ${param.max}.`;
      args[key] = value;
    } else {
      if (typeof value !== "string") return `${key} must be text.`;
      if (param.type === "choice" && !param.options.includes(value)) return `${key} must be one of: ${param.options.join(", ")}.`;
      if (param.type === "string" && (!value || value.length > param.maxLength)) return `${key} must be 1 to ${param.maxLength} characters.`;
      if (param.type === "string" && param.format === "date" && !validDate(value)) return `${key} must be a real date as YYYY-MM-DD.`;
      args[key] = value;
    }
  }
  for (const key of lookup.required ?? []) if (args[key] === undefined) return `${key} is required.`;
  return args;
}

async function readRows(db: D1Database, householdId: string, sections: readonly string[]): Promise<Row[]> {
  const { results } = await db
    .prepare(`SELECT id,section,data FROM care_entries WHERE household_id=? AND section IN (${sections.map(() => "?").join(",")}) ORDER BY section,id`)
    .bind(householdId, ...sections)
    .all<{ id: string; section: string; data: string }>();
  return results.flatMap(r => {
    try {
      // Pilot records predate field checks, so keep only text values.
      const data = Object.entries(JSON.parse(r.data) as Record<string, unknown>).filter(([, v]) => typeof v === "string");
      return [{ section: r.section, row: { ...Object.fromEntries(data), id: r.id } as Entry }];
    } catch { return []; }
  });
}

export async function runLookup(ctx: LookupContext, name: string, input?: unknown): Promise<LookupResult> {
  const member = await requireMember(ctx.db, ctx.who, ctx.householdId, "read");
  if (member instanceof Response) return { ok: false, error: "no_access", message: "This person can't read this household." };
  if (!isLookup(name)) return { ok: false, error: "unknown_lookup", message: "There is no lookup with that name." };
  const lookup = LOOKUPS[name];
  const args = readArgs(lookup, input);
  if (typeof args === "string") return { ok: false, error: "invalid_arguments", message: args };
  const today = ctx.today ?? careToday();
  const found = lookup.run(await readRows(ctx.db, ctx.householdId, lookup.sections), args, { ...ctx, today });
  if (!found) return { ok: false, error: "not_found", message: "No record with that id is available." };
  return { ok: true, lookup: name, today, ...found };
}

// What a model may call, as plain JSON Schema. No household or person appears here.
export const lookupDefinitions = () => Object.entries(LOOKUPS).map(([name, lookup]) => ({
  name,
  description: lookup.description,
  parameters: {
    type: "object",
    additionalProperties: false,
    required: lookup.required ?? [],
    properties: Object.fromEntries(Object.entries(lookup.params).map(([key, p]) => [key,
      p.type === "integer" ? { type: "integer", minimum: p.min, maximum: p.max, description: p.description }
      : p.type === "choice" ? { type: "string", enum: [...p.options], description: p.description }
      : { type: "string", maxLength: p.maxLength, description: p.description }])),
  },
}));
