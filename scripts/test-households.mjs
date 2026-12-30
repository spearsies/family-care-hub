// Household isolation, role and conflict tests against the real API handlers.
import assert from "node:assert/strict";
import { createD1, migrate } from "./d1-shim.mjs";
const { listHouseholds, createHousehold, exportHousehold, deleteHousehold } = await import("../lib/care/households.ts");
const { listEntries, createEntry, updateEntry, deleteEntry } = await import("../lib/care/entries.ts");
const { listMembers, addMember, changeRole, removeMember } = await import("../lib/care/members.ts");
const migrations = new URL("../drizzle/", import.meta.url);

const user = (id, email) => ({ "oai-authenticated-user-id": id, "oai-authenticated-user-email": email });
const req = (who, method = "GET", body, path = "/api") =>
  new Request("http://hub.test" + path, { method, headers: { "content-type": "application/json", ...(who || {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
const json = async res => ({ status: res.status, body: await res.json() });

// --- Pilot migration: today's single record and family list become the first household.
{
  const db = createD1();
  migrate(db, migrations, 0, 2);
  const payload = { schedules: [{ id: "s1", title: "Demo caregiver", date: "2026-12-28", start: "08:00", end: "12:00", cadence: "Weekly", status: "Confirmed" }], tasks: [{ id: "t1", title: "Demo task" }], payments: [], appointments: [], contacts: [], engagement: [], decisions: [], facilities: [], junk: [{ id: "x", title: "ignored" }] };
  db.raw.prepare("INSERT INTO care_state (id,payload,revision,updated_at) VALUES (1,?,3,'2026-12-01T00:00:00.000Z')").run(JSON.stringify(payload));
  db.raw.prepare("INSERT INTO care_members VALUES ('owner@example.com','u-owner','owner','2026-12-01'),('sis@example.com',NULL,'member','2026-12-02')").run();
  migrate(db, migrations, 2);
  const owner = user("u-owner", "owner@example.com");
  const list = await json(await listHouseholds(req(owner), db));
  assert.deepEqual(list.body.households, [{ id: "pilot", name: "Our family", role: "owner" }]);
  const entries = await json(await listEntries(req(owner), db, "pilot"));
  assert.equal(entries.body.entries.length, 2, "both pilot entries moved, unknown section dropped");
  assert.equal(entries.body.entries.find(e => e.id === "s1").data.title, "Demo caregiver");
  const sis = user("u-sis", "sis@example.com");
  const sisList = await json(await listHouseholds(req(sis), db));
  assert.deepEqual(sisList.body.households.map(h => h.role), ["caregiver"], "invited pilot member keeps access as caregiver");
  assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM care_state").get().n, 1, "old record kept as backup");
  assert.equal((await deleteHousehold(req(owner, "DELETE", { confirmName: "Our family" }), db, "pilot")).status, 200);
  assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM care_state").get().n, 0, "deleting the pilot household also clears the old backup");
  assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM care_members").get().n, 0);
  assert.equal((await json(await listHouseholds(req(owner), db))).body.households.length, 0);
}

// --- An unowned pilot must never be claimed by an arbitrary sign-in.
{
  const db = createD1();
  migrate(db, migrations, 0, 1);
  db.raw.prepare("INSERT INTO care_state (id,payload,revision,updated_at) VALUES (1,'{}',0,'2026-12-01')").run();
  migrate(db, migrations, 1);
  const first = await json(await listHouseholds(req(user("u-1", "first@example.com")), db));
  assert.equal(first.body.households.length, 0, "no implicit owner claim");
  const second = await json(await listHouseholds(req(user("u-2", "second@example.com")), db));
  assert.equal(second.body.households.length, 0, "no visitor can claim it without an invite");
}

// --- Two separate households.
const db = createD1();
migrate(db, migrations);
const alice = user("u-alice", "alice@example.com");
const bob = user("u-bob", "bob@example.com");
assert.equal((await createHousehold(req(null, "POST", { name: "A" }), db)).status, 401);
const A = (await json(await createHousehold(req(alice, "POST", { name: "Alice family" }), db))).body.household.id;
const B = (await json(await createHousehold(req(bob, "POST", { name: "Bob family" }), db))).body.household.id;
assert.notEqual(A, B);
const shift = { title: "Morning cover", date: "2027-01-04", start: "08:00", end: "12:00", cadence: "Weekly", status: "Confirmed", notes: "private" };
const made = await json(await createEntry(req(alice, "POST", { section: "schedules", data: { ...shift, extra: "dropped" } }), db, A));
assert.equal(made.status, 201);
const aliceEntry = made.body.entry;
assert.equal(aliceEntry.data.extra, undefined, "unknown fields are not stored");

// Isolation: Bob gets "not found" for everything of Alice's, even with the right IDs.
assert.equal((await listEntries(req(bob), db, A)).status, 404);
assert.equal((await createEntry(req(bob, "POST", { section: "tasks", data: { title: "x" } }), db, A)).status, 404);
assert.equal((await updateEntry(req(bob, "PATCH", { data: { title: "hacked" }, version: 1 }), db, A, aliceEntry.id)).status, 404);
assert.equal((await deleteEntry(req(bob, "DELETE"), db, A, aliceEntry.id)).status, 404);
assert.equal((await updateEntry(req(bob, "PATCH", { data: { ...shift, title: "hacked" }, version: 1 }), db, B, aliceEntry.id)).status, 404, "Alice's entry ID doesn't work through Bob's household");
assert.equal((await deleteEntry(req(bob, "DELETE"), db, B, aliceEntry.id)).status, 404);
assert.equal((await listMembers(req(bob), db, A)).status, 404);
assert.equal((await addMember(req(bob, "POST", { email: "bob@example.com" }), db, A)).status, 404);
assert.equal((await exportHousehold(req(bob), db, A)).status, 404);
assert.equal((await json(await listEntries(req(bob), db, B))).body.entries.length, 0);
assert.equal((await json(await listEntries(req(alice), db, A))).body.entries[0].data.title, "Morning cover", "Alice's entry is untouched");

// Validation.
assert.equal((await createEntry(req(alice, "POST", { section: "tasks", data: { title: "" } }), db, A)).status, 400);
assert.equal((await createEntry(req(alice, "POST", { section: "tasks", data: { title: "x", repeat: "Hourly" } }), db, A)).status, 400);
assert.equal((await createEntry(req(alice, "POST", { section: "schedules", data: { ...shift, end: "08:00" } }), db, A)).status, 400);
assert.equal((await createEntry(req(alice, "POST", { section: "nope", data: { title: "x" } }), db, A)).status, 400);
assert.equal((await createEntry(new Request("http://hub.test/api", { method: "POST", headers: { ...alice, origin: "https://evil.example" }, body: "{}" }), db, A)).status, 403);

// Conflicts: two people editing the same entry; different entries never collide.
const first = await json(await updateEntry(req(alice, "PATCH", { data: { ...shift, title: "Edit one" }, version: 1 }), db, A, aliceEntry.id));
assert.equal(first.status, 200);
assert.equal(first.body.entry.version, 2);
const stale = await json(await updateEntry(req(alice, "PATCH", { data: { ...shift, title: "Edit two" }, version: 1 }), db, A, aliceEntry.id));
assert.equal(stale.status, 409);
assert.equal(stale.body.entry.data.title, "Edit one", "conflict returns the current entry");
const t1 = (await json(await createEntry(req(alice, "POST", { section: "tasks", data: { title: "Task one" } }), db, A))).body.entry;
const t2 = (await json(await createEntry(req(alice, "POST", { section: "tasks", data: { title: "Task two" } }), db, A))).body.entry;
assert.equal((await updateEntry(req(alice, "PATCH", { data: { title: "Task one done" }, version: t1.version }), db, A, t1.id)).status, 200);
assert.equal((await updateEntry(req(alice, "PATCH", { data: { title: "Task two done" }, version: t2.version }), db, A, t2.id)).status, 200);

// Roles.
const carol = user("u-carol", "carol@example.com"); // caregiver
const dan = user("u-dan", "dan@example.com"); // viewer
const erin = user("u-erin", "erin@example.com"); // admin
assert.equal((await addMember(req(alice, "POST", { email: "Carol@Example.com", role: "caregiver" }), db, A)).status, 200);
assert.equal((await addMember(req(alice, "POST", { email: "dan@example.com", role: "viewer" }), db, A)).status, 200);
assert.equal((await addMember(req(alice, "POST", { email: "erin@example.com", role: "admin" }), db, A)).status, 200);
assert.equal((await addMember(req(alice, "POST", { email: "x@example.com", role: "owner" }), db, A)).status, 403, "nobody adds a second owner");
assert.equal((await addMember(req(alice, "POST", { email: "carol@example.com" }), db, A)).status, 409);
assert.equal((await json(await listHouseholds(req(carol), db))).body.households[0].role, "caregiver", "invite binds on first visit");
assert.equal((await createEntry(req(carol, "POST", { section: "tasks", data: { title: "Carol's task" } }), db, A)).status, 201);
assert.equal((await addMember(req(carol, "POST", { email: "y@example.com" }), db, A)).status, 403, "caregiver can't manage members");
assert.equal((await exportHousehold(req(carol), db, A)).status, 403);
assert.equal((await listEntries(req(dan), db, A)).status, 200, "viewer can read");
assert.equal((await createEntry(req(dan, "POST", { section: "tasks", data: { title: "x" } }), db, A)).status, 403, "viewer can't write");
assert.equal((await deleteEntry(req(dan, "DELETE"), db, A, t1.id)).status, 403);
assert.equal((await addMember(req(erin, "POST", { email: "z@example.com", role: "viewer" }), db, A)).status, 200, "admin adds a viewer");
assert.equal((await addMember(req(erin, "POST", { email: "w@example.com", role: "admin" }), db, A)).status, 403, "admin can't add an admin");
assert.equal((await removeMember(req(erin, "DELETE", undefined, "/api?email=alice@example.com"), db, A)).status, 403, "owner can't be removed");
assert.equal((await changeRole(req(erin, "PATCH", { email: "dan@example.com", role: "caregiver" }), db, A)).status, 200, "admin promotes viewer to caregiver");
assert.equal((await changeRole(req(erin, "PATCH", { email: "erin@example.com", role: "caregiver" }), db, A)).status, 403, "admin can't change an admin");
assert.equal((await removeMember(req(alice, "DELETE", undefined, "/api?email=alice@example.com"), db, A)).status, 403, "owner can't leave");
assert.equal((await removeMember(req(dan, "DELETE", undefined, "/api?email=dan@example.com"), db, A)).status, 200, "a member can leave");
assert.equal((await listEntries(req(dan), db, A)).status, 404, "after leaving, no access");
assert.equal((await removeMember(req(alice, "DELETE", undefined, "/api?email=carol@example.com"), db, A)).status, 200);
assert.equal((await listEntries(req(carol), db, A)).status, 404, "removed member loses access");

// Export, deletion and the audit trail.
const exported = await json(await exportHousehold(req(erin), db, A));
assert.equal(exported.status, 200);
assert.ok(exported.body.entries.every(e => typeof e.data === "object"));
assert.ok(!JSON.stringify(exported.body).includes("Bob family"), "export holds only this household");
assert.equal((await deleteEntry(req(alice, "DELETE"), db, A, t2.id)).status, 200);
assert.equal((await deleteEntry(req(alice, "DELETE"), db, A, t2.id)).status, 404);
const log = db.raw.prepare("SELECT action FROM audit_log WHERE household_id=? ORDER BY id").all(A).map(r => r.action);
assert.ok(log.includes("create") && log.includes("update") && log.includes("delete") && log.includes("export"));
assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM audit_log WHERE household_id=? AND user_id=?").get(A, "u-bob").n, 0, "Bob's refused attempts changed nothing");

// Bodies must be JSON.
assert.equal((await createEntry(new Request("http://hub.test/api", { method: "POST", headers: { ...alice, "content-type": "text/plain" }, body: JSON.stringify({ section: "tasks", data: { title: "form post" } }) }), db, A)).status, 400, "a text/plain cross-site form post is refused");
assert.equal((await createEntry(req(alice, "POST", { section: "tasks", data: { title: "x".repeat(200000) } }), db, A)).status, 400, "oversized body refused");

// Deleting a household.
assert.equal((await deleteHousehold(req(erin, "DELETE", { confirmName: "Alice family" }), db, A)).status, 403, "an admin can't delete the household");
assert.equal((await deleteHousehold(req(bob, "DELETE", { confirmName: "Alice family" }), db, A)).status, 404, "an outsider can't even see it");
assert.equal((await deleteHousehold(req(alice, "DELETE", { confirmName: "alice family" }), db, A)).status, 400, "the name must match exactly");
const bobBefore = (await json(await listEntries(req(bob), db, B))).body.entries.length;
assert.equal((await deleteHousehold(req(alice, "DELETE", { confirmName: "Alice family" }), db, A)).status, 200);
for (const table of ["care_entries", "household_members", "audit_log"]) assert.equal(db.raw.prepare(`SELECT COUNT(*) n FROM ${table} WHERE household_id=?`).get(A).n, 0, table + " cleared");
assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM households WHERE id=?").get(A).n, 0);
assert.equal((await listEntries(req(alice), db, A)).status, 404);
assert.equal((await json(await listEntries(req(bob), db, B))).body.entries.length, bobBefore, "other households untouched");

// Household limits.
for (const n of [1, 2, 3]) assert.equal((await createHousehold(req(alice, "POST", { name: "Extra " + n }), db)).status, 201);
assert.equal((await createHousehold(req(alice, "POST", { name: "Too many" }), db)).status, 400);
console.log("Household migration, isolation, role, conflict, validation and export tests passed.");

// Invitation messages: no live email, only a mocked provider.
{
  const { resendInvite } = await import("../lib/care/members.ts");
  const db = createD1();
  migrate(db, migrations, 0, 3);
  const owner = user("invite-owner", "owner@example.com");
  const H = (await json(await createHousehold(req(owner,"POST",{name:"Private test household"}),db))).body.household.id;
  const cfg = { RESEND_API_KEY:"mock-only", FCH_INVITE_FROM:"noreply@example.com", FCH_INVITE_ORIGIN:"https://staging.example.test" };
  const old = await json(await addMember(req(owner,"POST",{email:"old@example.com",role:"viewer"}),db,H,cfg));
  assert.match(old.body.notice,/migration/);
  migrate(db,migrations,3);
  const originalFetch = globalThis.fetch;
  let calls = 0, providerOk = true;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(url,"https://api.resend.com/emails");
    assert.equal(new Headers(init.headers).get("authorization"),"Bearer mock-only");
    const body=JSON.parse(init.body);
    assert.ok(body.to.length===1 && body.to[0].endsWith("@example.com"));
    assert.ok(body.html.includes("https://staging.example.test/auth/sign-in"));
    assert.ok(body.text.includes("https://staging.example.test/auth/sign-in"));
    assert.ok(!JSON.stringify(body).includes("family-care-hub.stan-spears.workers.dev"));
    assert.ok(!JSON.stringify(body).includes("Private test household"));
    return providerOk ? Response.json({id:"mock-message-id"}) : Response.json({message:"failure"},{status:500});
  };
  try {
    const { sendInviteMail, mailConfigured } = await import("../lib/care/invite-mail.ts");
    for (const origin of [undefined, "", "http://staging.example.test", "https://user:secret@staging.example.test", "https://staging.example.test/path", "https://staging.example.test/?next=evil", "https://staging.example.test/#fragment", "invalid", 'https://foo"bar.test', "https://foo'bar.test", "https://stage.example.test/\\evil", "https://stage.example.test/\n"]) {
      const invalid = { ...cfg, FCH_INVITE_ORIGIN: origin };
      assert.equal(mailConfigured(invalid), false);
      assert.equal(await sendInviteMail(invalid, "new@example.com"), false);
    }
    assert.equal(calls, 0, "invalid destinations never contact the provider");
    assert.equal(mailConfigured({ ...cfg, FCH_INVITE_ORIGIN: cfg.FCH_INVITE_ORIGIN + "/" }), true);
    const invite=await json(await addMember(req(owner,"POST",{email:"new@example.com",role:"caregiver"}),db,H,cfg));
    assert.equal(invite.body.members.find(m=>m.email==="new@example.com").inviteStatus,"accepted");
    assert.equal(calls,1);
    assert.equal((await json(await resendInvite(req(owner,"PUT",{email:"new@example.com"}),db,H,cfg))).status,200);
    assert.equal(calls,1,"cooldown prevents duplicate emails");
    const caregiver=user("new-id","new@example.com");
    await listHouseholds(req(caregiver),db);
    const joined=(await json(await listMembers(req(owner),db,H))).body.members.find(m=>m.email==="new@example.com");
    assert.equal(joined.joined,true); assert.ok(joined.joinedAt);
    assert.equal((await resendInvite(req(caregiver,"PUT",{email:"old@example.com"}),db,H,cfg)).status,403);
    assert.equal((await resendInvite(req(owner,"PUT",{email:"new@example.com"}),db,H,cfg)).status,400);
    assert.equal((await resendInvite(req(user("stranger","stranger@example.com"),"PUT",{email:"old@example.com"}),db,H,cfg)).status,404);
    assert.equal(calls,1);
    providerOk=false;
    const failed=await json(await resendInvite(req(owner,"PUT",{email:"old@example.com"}),db,H,cfg));
    assert.equal(failed.body.members.find(m=>m.email==="old@example.com").inviteStatus,"failed");
    assert.equal(calls,2);
    await removeMember(req(owner,"DELETE",undefined,"/api?email=old@example.com"),db,H);
    await addMember(req(owner,"POST",{email:"old@example.com",role:"viewer"}),db,H,cfg);
    assert.equal(calls,2,"delete and re-add cannot bypass cooldown");
  } finally { globalThis.fetch=originalFetch; }
}
console.log("Invitation migration, email payload, joined dates, permission and cooldown tests passed.");
