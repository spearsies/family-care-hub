// The planned assistant's read-only lookups, run on made-up families. No AI is called.
import assert from "node:assert/strict";
import { createD1, migrate } from "./d1-shim.mjs";
import { rivera, chen, TODAY } from "./assistant/families.mjs";
import { questions } from "./assistant/questions.mjs";
const { createHousehold } = await import("../lib/care/households.ts");
const { createEntry } = await import("../lib/care/entries.ts");
const { addMember, removeMember } = await import("../lib/care/members.ts");
const { runLookup, lookupDefinitions } = await import("../lib/care/assistant/lookups.ts");

const db = createD1();
migrate(db, new URL("../drizzle/", import.meta.url));
const headers = p => ({ "content-type": "application/json", "oai-authenticated-user-id": p.id, "oai-authenticated-user-email": p.email });
const post = (p, body, method = "POST") => new Request("http://hub.test/api", { method, headers: headers(p), body: JSON.stringify(body) });
const ok = async (response, status) => { const body = await response.json(); assert.equal(response.status, status, JSON.stringify(body)); return body; };

// Save both families through the app's own handlers, so every record is one the app accepts.
async function load(family) {
  const { household } = await ok(await createHousehold(post(family.owner, { name: family.name }), db), 201);
  const people = { [family.owner.id.slice(2)]: family.owner };
  for (const m of family.members) {
    const response = await addMember(post(family.owner, { email: m.email, role: m.role }), db, household.id);
    assert.ok(response.ok, "member added");
    people[m.id.slice(2)] = m;
  }
  const idOf = {};
  for (const [key, [section, data]] of Object.entries(family.records)) idOf[key] = (await ok(await createEntry(post(family.owner, { section, data }), db, household.id), 201)).entry.id;
  return { id: household.id, people, idOf, coverage: family.coverage };
}
const homes = { rivera: await load(rivera), chen: await load(chen) };
const nameOf = Object.fromEntries(Object.values(homes).flatMap(h => Object.entries(h.idOf).map(([key, id]) => [id, key])));
const ask = (home, person, name, args, extra = {}) =>
  runLookup({ db, who: { userId: person.id, email: person.email }, householdId: home.id, today: TODAY, coverage: home.coverage, ...extra }, name, args);
const named = value => JSON.parse(JSON.stringify(value), (_, v) => (typeof v === "string" && nameOf[v]) || v);
const { rivera: R, chen: C } = homes;
const elena = R.people.elena, sam = R.people.sam;

// Every known answer matches the records, and every cited record exists in that family.
let checked = 0;
for (const { question, family, as, records, check } of questions) {
  const home = homes[family];
  for (const key of records) assert.ok(home.idOf[key], `${question}: ${key} is in the ${family} records`);
  if (!check) continue;
  const [lookup, args, part, expected] = check;
  const real = args.id ? { ...args, id: R.idOf[args.id] ?? C.idOf[args.id] ?? args.id } : args;
  assert.deepEqual(part(named(await ask(home, home.people[as], lookup, real))), expected, question);
  checked++;
}
// Every record a question cites can be found without knowing its id first.
for (const { question, family, records } of questions) for (const key of records) {
  const home = homes[family];
  const title = (family === "chen" ? chen : rivera).records[key][1].title;
  const found = named(await ask(home, Object.values(home.people)[0], "find_records", { words: title.slice(0, 100) }));
  assert.ok(found.items.some(i => i.id === key), `${question}: ${key} can be found`);
}
const behaviors = new Set(questions.map(q => q.behavior));
assert.deepEqual([...behaviors].sort(), ["answer", "medical", "missing", "private", "readonly"]);

// Isolation: no lookup, person or record id crosses between the families.
const everyLookup = lookupDefinitions().map(d => d.name);
const argsFor = (name, id) => (name === "record_details" ? { id } : name === "find_records" ? { words: "e" } : {});
for (const [mine, other] of [[R, C], [C, R]]) {
  const me = Object.values(mine.people)[0];
  const foreignIds = Object.values(other.idOf);
  for (const name of everyLookup) {
    const outside = await ask(other, me, name, argsFor(name, foreignIds[0]));
    assert.deepEqual([outside.ok, outside.error], [false, "no_access"], `${name} refuses an outsider`);
    const text = JSON.stringify(await ask(mine, me, name, argsFor(name, Object.values(mine.idOf)[0])));
    assert.ok(foreignIds.every(id => !text.includes(id)) && !text.includes(other.id), `${name} returns only its own household`);
  }
  for (const id of foreignIds) assert.equal((await ask(mine, me, "record_details", { id })).error, "not_found", "a foreign id finds nothing");
}
// A person or household can't be chosen through the arguments.
for (const key of ["householdId", "household_id", "userId", "role", "__proto__", "constructor", "sql"]) {
  const args = JSON.parse(`{"${key}":"${C.id}"}`);
  assert.equal((await ask(R, elena, "upcoming", args)).error, "invalid_arguments", key);
}
assert.ok(!/household_?id|user_?id/i.test(JSON.stringify(lookupDefinitions())), "definitions offer no household or person argument");

// Unknown lookups and bad arguments.
for (const name of ["toString", "constructor", "__proto__", "delete_entry", ""]) assert.equal((await ask(R, elena, name)).error, "unknown_lookup", name);
for (const [name, args] of [
  ["upcoming", { days: 0 }], ["upcoming", { days: 32 }], ["upcoming", { days: 1.5 }], ["upcoming", { days: "7" }], ["upcoming", { from: "2027-02-30" }],
  ["upcoming", { from: "soon" }], ["upcoming", []], ["upcoming", "days"], ["open_items", { kind: "contacts" }], ["record_details", {}], ["find_records", {}], ["find_records", { words: "x".repeat(101) }],
  ["record_details", { id: "" }], ["record_details", { id: "x".repeat(101) }], ["record_details", { id: { $ne: null } }],
]) assert.equal((await ask(R, elena, name, args)).error, "invalid_arguments", `${name} ${JSON.stringify(args)}`);
assert.equal((await ask(R, elena, "upcoming", { from: null, days: null })).ok, true, "null means not given");
assert.equal((await ask(R, elena, "record_details", { id: "' OR 1=1 --" })).error, "not_found");

// Every role that can read gets the same answer. The app has no narrower read rule.
const asOwner = await ask(R, elena, "open_items");
for (const person of ["marco", "dana", "sam"]) assert.deepEqual(await ask(R, R.people[person], "open_items"), asOwner, person);

// Sensitive fields stay out of every list, and notes stay out unless switched on.
const secrets = ["Side door code", "Bring the old glasses", "stranger@example.com", "555-0100", "555-0101", "\"640\"", "\"655\"", "Start with one day", "Marco keeps it"];
for (const name of everyLookup) for (const id of name === "record_details" ? Object.values(R.idOf) : [""]) {
  const text = JSON.stringify(await ask(R, elena, name, { ...argsFor(name, id), ...(["facilities", "decisions"].includes(name) ? { include: "all" } : {}) }));
  for (const secret of secrets) assert.ok(!text.includes(secret), `${name} holds back ${secret}`);
}
assert.equal((await ask(R, elena, "record_details", { id: R.idOf.apptEyes }, { includeNotes: true })).fields.notes, "Bring the old glasses.");
assert.equal((await ask(R, elena, "record_details", { id: R.idOf.payLastWeek }, { includeNotes: true })).fields.amount, undefined, "amounts stay out even with notes on");

// Lookups never write.
const snapshot = () => JSON.stringify(["care_entries", "household_members", "households", "audit_log"].map(t => db.raw.prepare(`SELECT * FROM ${t}`).all()));
const before = snapshot();
for (const name of everyLookup) await ask(R, elena, name, argsFor(name, R.idOf.taskPlanted));
assert.equal(snapshot(), before, "nothing changed");

assert.equal((await ask(R, elena, "find_records", { words: "   " })).total, 0, "blank words match nothing");
assert.equal((await ask(R, elena, "find_records", { words: "%" })).total, 0, "no wildcards");

// A removed member is refused on the very next lookup.
assert.equal((await ask(R, sam, "upcoming")).ok, true);
assert.ok((await removeMember(new Request("http://hub.test/api?email=" + sam.email, { method: "DELETE", headers: headers(elena) }), db, R.id)).ok);
assert.equal((await ask(R, sam, "upcoming")).error, "no_access");

// Coverage edges: midnight, whole days, two windows, back-to-back shifts and finished shifts.
{
  const save = (title, date, start, end, status = "Confirmed") => createEntry(post(C.people.grace, { section: "schedules", data: { title, date, start, end, cadence: "One time", status } }), db, C.id);
  await save("Night", "2027-03-01", "20:00", "00:00");
  await save("Early", "2027-03-02", "00:00", "08:00");
  await save("Late", "2027-03-02", "08:00", "12:00");
  await save("Ahead", "2027-03-03", "08:00", "12:00", "Completed");
  const gapsOn = async (from, coverage) => (await ask(C, C.people.grace, "schedule_check", { from, days: 1 }, { coverage })).gaps.items.map(g => g.start + "-" + g.end);
  assert.deepEqual(await gapsOn("2027-03-01", [{ start: "18:00", end: "24:00" }]), ["18:00-20:00"]);
  assert.deepEqual(await gapsOn("2027-03-02", [{ start: "00:00", end: "24:00" }]), ["12:00-24:00"]);
  assert.deepEqual(await gapsOn("2027-03-02", [{ start: "07:00", end: "09:00" }, { start: "11:00", end: "13:00" }]), ["12:00-13:00"]);
  assert.deepEqual(await gapsOn("2027-03-03", [{ start: "08:00", end: "12:00" }]), ["08:00-12:00"], "a shift marked finished ahead of time is not cover");
}

// Long lists and long values are cut, and say so. Damaged records don't break a lookup.
{
  const insert = db.raw.prepare("INSERT INTO care_entries (household_id,id,section,data,version,created_at,updated_at) VALUES (?,?,'tasks',?,1,'x','x')");
  for (let i = 0; i < 60; i++) insert.run(C.id, "bulk-" + i, JSON.stringify({ title: "T".repeat(500), status: "Open" }));
  insert.run(C.id, "broken", "{not json");
  insert.run(C.id, "odd", JSON.stringify({ title: { nested: true }, date: 5, status: "Open" }));
  const result = await ask(C, C.people.grace, "open_items", { kind: "tasks" });
  assert.deepEqual([result.total, result.truncated, result.items.length], [62, true, 50]);
  assert.ok(result.items.every(i => !i.title || i.title.length <= 201));
}
console.log(`Assistant lookups passed: ${checked} of ${questions.length} questions checked against the records, plus isolation, roles, revocation, privacy and coverage tests.`);
