// Browser-side calls to the household API.
import { sections, type Entry } from "./data";

export type Role = "owner" | "admin" | "caregiver" | "viewer";
export type Household = { id: string; name: string; role: Role };
export type Data = Record<string, Entry[]>;
type EntryView = { id: string; section: string; data: Entry; version: number; updatedAt: string };
export class ApiError extends Error {
  constructor(message: string, public status: number, public body: Record<string, unknown> = {}) { super(message); }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { cache: "no-store", ...init, headers: init?.body ? { "Content-Type": "application/json" } : undefined });
  let body: Record<string, unknown> = {};
  try { body = await res.json() as Record<string, unknown>; } catch { /* not JSON */ }
  if (!res.ok) throw new ApiError(typeof body.error === "string" ? body.error : `The server returned an error (${res.status}).`, res.status, body);
  return body as T;
}
const base = (householdId: string) => "/api/households/" + encodeURIComponent(householdId);

export const getHouseholds = () => call<{ households: Household[] }>("/api/households").then(r => r.households);
export const createHousehold = (name: string) => call<{ household: Household }>("/api/households", { method: "POST", body: JSON.stringify({ name }) }).then(r => r.household);

export type Loaded = { data: Data; versions: Record<string, number>; role: Role; updatedAt: string };
export async function getEntries(householdId: string): Promise<Loaded> {
  const r = await call<{ entries: EntryView[]; role: Role }>(base(householdId) + "/entries");
  const data: Data = Object.fromEntries(sections.map(s => [s.id, [] as Entry[]]));
  const versions: Record<string, number> = {};
  let updatedAt = "";
  for (const e of r.entries) {
    (data[e.section] ||= []).push(e.data);
    versions[e.id] = e.version;
    if (e.updatedAt > updatedAt) updatedAt = e.updatedAt;
  }
  return { data, versions, role: r.role, updatedAt };
}

const stripId = (row: Entry) => { const copy: Record<string, string> = { ...row }; delete copy.id; return copy; };
export const createEntry = (householdId: string, section: string, row: Entry) =>
  call<{ entry: EntryView }>(base(householdId) + "/entries", { method: "POST", body: JSON.stringify({ section, data: stripId(row) }) }).then(r => r.entry);
export const updateEntry = (householdId: string, row: Entry, version: number) =>
  call<{ entry: EntryView }>(base(householdId) + "/entries/" + encodeURIComponent(row.id), { method: "PATCH", body: JSON.stringify({ data: stripId(row), version }) }).then(r => r.entry);
export const deleteEntry = (householdId: string, id: string) =>
  call<{ deleted: string }>(base(householdId) + "/entries/" + encodeURIComponent(id), { method: "DELETE" });

export type MemberView = { email: string; role: Role; joined: boolean; addedAt: string; you: boolean };
type Members = { members: MemberView[]; role: Role };
export const getMembers = (householdId: string) => call<Members>(base(householdId) + "/members");
export const addMember = (householdId: string, email: string, role: Role) => call<Members>(base(householdId) + "/members", { method: "POST", body: JSON.stringify({ email, role }) });
export const changeRole = (householdId: string, email: string, role: Role) => call<Members>(base(householdId) + "/members", { method: "PATCH", body: JSON.stringify({ email, role }) });
export const removeMember = (householdId: string, email: string) => call<Partial<Members> & { left?: boolean }>(base(householdId) + "/members?email=" + encodeURIComponent(email), { method: "DELETE" });
export const exportUrl = (householdId: string) => base(householdId) + "/export";
export const deleteHousehold = (householdId: string, confirmName: string) =>
  call<{ deleted: boolean }>(base(householdId), { method: "DELETE", body: JSON.stringify({ confirmName }) });


export async function signOut() {
  const config = await call<{mode:string}>("/api/auth/config");
  if(config.mode==="sites"){window.location.assign("/signout-with-chatgpt?return_to=%2F");return;}
  await call<{ok:boolean}>("/api/auth/logout",{method:"POST",body:"{}"});
  window.localStorage.removeItem("care-household");
  window.location.replace("/");
}
