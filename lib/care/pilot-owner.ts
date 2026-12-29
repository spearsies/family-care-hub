// Deployment-specific pilot bootstrap policy. Only withDb sets this from the
// server's trusted environment configuration; never from request input.
const owners = new WeakMap<D1Database, string>();
export function setPilotOwner(db: D1Database, configuredEmail: string | undefined) {
  const email = configuredEmail?.trim().toLowerCase();
  if (email) owners.set(db, email); else owners.delete(db);
}
export function isPilotOwner(db: D1Database, email: string): boolean {
  return !!email && owners.get(db) === email.trim().toLowerCase();
}
