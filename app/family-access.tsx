"use client";
import { useEffect, useState } from "react";
import { Users, X, Trash2, Plus } from "lucide-react";

type MemberView = { email: string; role: "owner" | "member"; joined: boolean; addedAt: string; you: boolean };
type MembersResponse = { members?: MemberView[]; canManage?: boolean; error?: string };

async function call(input: string, init?: RequestInit): Promise<MembersResponse> {
  const res = await fetch(input, { cache: "no-store", ...init });
  let body: MembersResponse;
  try { body = await res.json() as MembersResponse; } catch { body = {}; }
  if (!res.ok) throw Error(body.error || "Family access is unavailable right now.");
  return body;
}

export default function FamilyAccess({ onClose }: { onClose: () => void }) {
  const [members, setMembers] = useState<MemberView[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const apply = (body: MembersResponse) => { setMembers(body.members || []); setCanManage(!!body.canManage); };

  useEffect(() => {
    call("/api/care/members").then(apply).catch(e => setError((e as Error).message)).finally(() => setBusy(false));
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function run(action: () => Promise<MembersResponse>) {
    setBusy(true); setError("");
    try { apply(await action()); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => call("/api/care/members", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }))) setEmail("");
  }
  const remove = (who: string) => run(() => call("/api/care/members?email=" + encodeURIComponent(who), { method: "DELETE" }));

  return <div className="modal-backdrop" onClick={() => !busy && onClose()}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="access-title" onClick={e => e.stopPropagation()}>
      <header><div><h2 id="access-title"><Users size={20} /> Family access</h2><p>Only the people listed here can open the care hub.</p></div><button className="icon-btn" aria-label="Close family access" onClick={onClose}><X size={22} /></button></header>
      <div className="form-body">
        {error && <div className="banner error wide" role="alert">{error}</div>}
        <ul className="wide member-list">
          {members.map(m => <li key={m.email} className="member-row">
            <span><strong>{m.email}</strong>{m.you ? " (you)" : ""}<small>{m.role === "owner" ? "Owner" : m.joined ? "Family member" : "Invited, not signed in yet"}</small></span>
            {canManage && m.role !== "owner" && <button className="icon-btn danger" aria-label={"Remove " + m.email} title="Remove access" disabled={busy} onClick={() => remove(m.email)}><Trash2 size={18} /></button>}
          </li>)}
          {!members.length && !error && <li className="subtle">{busy ? "Loading…" : "No one listed yet."}</li>}
        </ul>
        {canManage ? <form className="wide member-add" onSubmit={add}>
          <label>Add a family member by email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" /></label>
          <button type="submit" className="primary" disabled={busy || !email}><Plus size={18} /> Add</button>
        </form> : <p className="wide subtle">Ask the hub owner to add or remove family members.</p>}
        <p className="wide subtle">They sign in with ChatGPT using this email. Removing someone takes effect on their next request.</p>
      </div>
    </section>
  </div>;
}
