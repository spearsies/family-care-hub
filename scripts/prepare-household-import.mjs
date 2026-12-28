// Run locally against an exported JSON file. Never commit the export or SQL output.
// Creates pending invitations so the new provider's verified IDs bind on first sign-in.
import fs from "node:fs";
const [file, owner] = process.argv.slice(2);
const normalize = x => typeof x === "string" ? x.trim().toLowerCase() : "";
const email = x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x) && x.length<=254;
if (!file || !email(normalize(owner))) throw Error("Usage: node scripts/prepare-household-import.mjs export.json owner@example.com");
const d=JSON.parse(fs.readFileSync(file,"utf8"));
const h=d.household;
const roles=new Set(["owner","admin","caregiver","viewer"]);
const sections=new Set(["schedules","payments","appointments","tasks","contacts","engagement","decisions","facilities"]);
const nonempty=x=>typeof x==="string" && x.length>0 && !x.includes("\0");
const date=x=>nonempty(x)&&!Number.isNaN(Date.parse(x));
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
if (!nonempty(h?.id)||!nonempty(h?.name)||!date(h.created_at)||!Array.isArray(d.members)||!Array.isArray(d.entries)) throw Error("Invalid household export.");
const owners=d.members.filter(m=>m.role==="owner");
if (owners.length!==1||normalize(owners[0].email)!==normalize(owner)) throw Error("Export owner differs from the designated owner. Resolve ownership explicitly before migration.");
const seenEmails=new Set(),seenIds=new Set(),sql=[];
sql.push("INSERT INTO households (id,name,created_at,created_by) VALUES ("+[q(h.id),q(h.name),q(h.created_at),"NULL"].join(",")+");");
for (const m of d.members) {
 const e=normalize(m.email);
 if (!email(e)||seenEmails.has(e)||!roles.has(m.role)||!date(m.added_at)) throw Error("Invalid or duplicate membership.");
 seenEmails.add(e);
 sql.push("INSERT INTO household_members (household_id,email,user_id,role,added_at) VALUES ("+[q(h.id),q(e),"NULL",q(m.role),q(m.added_at)].join(",")+");");
}
for (const r of d.entries) {
 if (!nonempty(r.id)||seenIds.has(r.id)||!sections.has(r.section)||!r.data||typeof r.data!=="object"||Array.isArray(r.data)||!Number.isSafeInteger(r.version)||r.version<1||!date(r.created_at)||!date(r.updated_at)) throw Error("Invalid or duplicate care entry.");
 seenIds.add(r.id);
 sql.push("INSERT INTO care_entries (household_id,id,section,data,version,created_at,created_by,updated_at,updated_by) VALUES ("+[q(h.id),q(r.id),q(r.section),q(JSON.stringify(r.data)),r.version,q(r.created_at),"NULL",q(r.updated_at),"NULL"].join(",")+");");
}
process.stdout.write(sql.join("\n")+"\n");
console.error("Prepared "+d.members.length+" member(s) and "+d.entries.length+" care record(s). Export does not include historic audit events.");
