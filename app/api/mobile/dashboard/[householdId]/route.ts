import { identify, requireMember } from "../../../lib/care/auth.ts";
import { respond } from "../../../lib/care/http.ts";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const { householdId } = await params;
  
  const db = process.env.DB_BINDING ? (globalThis as any).DB : null;
  const who = await identify(request, db);
  if (!who) return respond({ error: "Sign in required." }, 401);

  const m = await requireMember(db, who, householdId, "read");
  if (m instanceof Response) return m;

  try {
    const household = await db.prepare("SELECT id, name FROM households WHERE id=?").bind(householdId).first();
    
    const today = new Date().toISOString().slice(0, 10);
    const shifts = await db.prepare("SELECT * FROM care_entries WHERE household_id=? AND section='schedules' AND date=?").bind(householdId, today).all();
    const tasks = await db.prepare("SELECT * FROM care_entries WHERE household_id=? AND section='tasks' AND status='urgent'").bind(householdId).all();
    const appointments = await db.prepare("SELECT * FROM care_entries WHERE household_id=? AND section='appointments' AND date=?").bind(householdId, today).all();

    return respond({
      household: {
        id: household.id,
        name: household.name
      },
      user: {
        userId: who.userId,
        role: m.role
      },
      today: {
        shifts: shifts.results,
        urgentTasks: tasks.results,
        appointments: appointments.results
      },
      alerts: []
    });
  } catch (e) {
    console.error("Dashboard API Error:", e);
    return respond({ error: "Internal server error." }, 500);
  }
}
EOF
