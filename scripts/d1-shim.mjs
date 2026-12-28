// A minimal stand-in for Cloudflare D1 over Node's built-in SQLite, for tests.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";

class Statement {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new Statement(this.db, this.sql, args.map(a => (a === undefined ? null : a))); }
  async first() { return this.db.prepare(this.sql).get(...this.args) ?? null; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args), success: true }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.args); return { success: true, meta: { changes: Number(r.changes) } }; }
}

export function createD1() {
  const db = new DatabaseSync(":memory:");
  return {
    raw: db,
    prepare: sql => new Statement(db, sql),
    async batch(statements) {
      db.exec("BEGIN");
      try { const out = []; for (const s of statements) out.push(await s.run()); db.exec("COMMIT"); return out; }
      catch (error) { db.exec("ROLLBACK"); throw error; }
    },
  };
}

// Apply drizzle migrations numbered from `from` up to, not including, `upTo`.
export function migrate(d1, dir, from = 0, upTo = Infinity) {
  for (const file of readdirSync(dir).filter(f => f.endsWith(".sql")).sort()) {
    const n = Number(file.slice(0, 4));
    if (n < from) continue;
    if (n >= upTo) break;
    for (const statement of readFileSync(new URL(file, dir), "utf8").split("--> statement-breakpoint")) {
      if (statement.trim()) d1.raw.exec(statement);
    }
  }
}
