"use client";
import { useEffect, useState } from "react";
import { Users, X, Trash2, Plus, Download, LogOut, AlertTriangle } from "lucide-react";
import * as api from "./care-client";
import type { MemberView, Role } from "./care-client";

const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Admin", caregiver: "Caregiver", viewer: "Viewer" };
const ROLE_HELP: Record<Role, string> = {
  owner: "Everything, including the household itself",
  admin: "Edit records and manage caregivers and viewers",
  caregiver: "Add and edit care records",
  viewer: "Read only",
};
// Mirrors lib/care/roles.ts canAssign; the server enforces it.
const assignable = (actor: Role): Role[] => (actor === "owner" ? ["admin", "caregiver", "viewer"] : actor === "admin" ? ["caregiver", "viewer"] : []);

export default function FamilyAccess({ householdId, householdName, onClose, onLeft }: { householdId: string; householdName: string; onClose: () => void; onLeft: () => void }) {
  const [members, setMembers] = useState<MemberView[]>([]);
  const [myRole, setMyRole] = useState<Role>("viewer");
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState<Role>("caregiver");
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const apply = (body: { members?: MemberView[]; role?: Role; notice?: string }) => { if (body.notice) setNotice(body.notice); if (body.members) setMembers(body.members); if (body.role) setMyRole(body.role); };
  const options = assignable(myRole);
  const manages = options.length > 0;
  const me = members.find(m => m.you);

  useEffect(() => {
    api.getMembers(householdId).then(apply).catch(e => setError((e as Error).message)).finally(() => setBusy(false));
  }, [householdId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function run(action: () => Promise<{ members?: MemberView[]; role?: Role; notice?: string }>) {
    setBusy(true); setError(""); setNotice("");
    try { apply(await action()); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => api.addMember(householdId, email, newRole))) setEmail("");
  }
  async function leave() {
    if (!me || !window.confirm(`Leave ${householdName}? You'll need a new invite to get back in.`)) return;
    setBusy(true); setError("");
    try { await api.removeMember(householdId, me.email); onLeft(); } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  async function removeHousehold(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try { await api.deleteHousehold(householdId, confirmName); onLeft(); } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return <div className="modal-backdrop" onClick={() => !busy && onClose()}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="access-title" onClick={e => e.stopPropagation()}>
      <header><div><h2 id="access-title"><Users size={20} /> Family access</h2><p>Only the people listed here can open {householdName}.</p></div><button className="icon-btn" aria-label="Close family access" onClick={onClose}><X size={22} /></button></header>
      <div className="form-body">
        {notice && <div className="wide subtle" role="status">{notice}</div>}
        {error && <div className="banner error wide" role="alert">{error}</div>}
        <ul className="wide member-list">
          {members.map(m => {
            const editable = manages && m.role !== "owner" && options.includes(m.role) && !m.you;
            return <li key={m.email} className="member-row">
              <span><strong>{m.email}</strong>{m.you ? " (you)" : ""}<small>{ROLE_LABEL[m.role]}{m.joined ? " · Joined" : " · Pending"}</small><small>Added {new Date(m.addedAt).toLocaleDateString()}{m.joinedAt ? " · Joined " + new Date(m.joinedAt).toLocaleDateString() : ""}</small>{!m.joined && <small>{m.inviteStatus === "accepted" ? "Email accepted by sender" : m.inviteStatus === "failed" ? "Email not confirmed" : m.inviteStatus === "sending" ? "Email attempt pending confirmation" : "Email not sent"}{m.inviteAttemptAt ? " · " + new Date(m.inviteAttemptAt).toLocaleString() : ""}</small>}</span>
              <span className="member-actions">
                {editable && <select aria-label={"Role for " + m.email} value={m.role} disabled={busy} onChange={e => run(() => api.changeRole(householdId, m.email, e.target.value as Role))}>{options.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>}
                {editable && !m.joined && <button className="secondary small" disabled={busy} onClick={() => run(() => api.resendInvite(householdId, m.email))}>{m.inviteStatus ? "Resend invitation" : "Send invitation"}</button>}
                {editable && <button className="icon-btn danger" aria-label={"Remove " + m.email} title="Remove access" disabled={busy} onClick={() => run(() => api.removeMember(householdId, m.email))}><Trash2 size={18} /></button>}
              </span>
            </li>;
          })}
          {!members.length && !error && <li className="subtle">{busy ? "Loading…" : "No one listed yet."}</li>}
        </ul>
        {manages ? <form className="wide member-add" onSubmit={add}>
          <label>Invite by email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" /></label>
          <label className="role-pick">Role<select value={newRole} onChange={e => setNewRole(e.target.value as Role)}>{options.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></label>
          <button type="submit" className="primary" disabled={busy || !email}><Plus size={18} /> Invite</button>
        </form> : <p className="wide subtle">Ask the household owner or an admin to add or remove people.</p>}
        <ul className="wide role-help">{(["owner", "admin", "caregiver", "viewer"] as Role[]).map(r => <li key={r}><strong>{ROLE_LABEL[r]}:</strong> {ROLE_HELP[r]}</li>)}</ul>
        <p className="wide subtle">Invited people sign in with their exact email address and an emailed verification code. If email sending is unavailable, share the <a href="/auth/sign-in">sign-in page</a> manually. Email acceptance does not guarantee inbox delivery. Removing someone takes effect on their next request.</p>
        <div className="wide access-footer">
          {(myRole === "owner" || myRole === "admin") && <a className="secondary small" href={api.exportUrl(householdId)} download><Download size={16} /> Export household data</a>}
          {myRole !== "owner" && me && <button className="secondary small" disabled={busy} onClick={leave}><LogOut size={16} /> Leave household</button>}
          {myRole === "owner" && !deleting && <button className="secondary small danger-text" onClick={() => setDeleting(true)}><Trash2 size={16} /> Delete household</button>}
        </div>
        {myRole === "owner" && deleting && <form className="wide danger-zone" onSubmit={removeHousehold}>
          <p><AlertTriangle size={18} /> This permanently deletes {householdName}, every record in it and everyone&apos;s access. It can&apos;t be undone. Export the data first if you want a copy.</p>
          <label>Type <strong>{householdName}</strong> to confirm<input value={confirmName} onChange={e => setConfirmName(e.target.value)} autoComplete="off" /></label>
          <div className="access-footer"><button type="button" className="secondary small" onClick={() => { setDeleting(false); setConfirmName(""); }}>Cancel</button><button className="delete-button" disabled={busy || confirmName.trim() !== householdName}>Delete permanently</button></div>
        </form>}
      </div>
    </section>
  </div>;
}
