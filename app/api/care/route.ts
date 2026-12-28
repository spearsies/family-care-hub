import { env } from "cloudflare:workers";
import { seed, sections } from "../../data";
import { shiftValidation } from "../../care-calendar";
export const dynamic = "force-dynamic";
const respond = (body: unknown, status=200) => Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
async function access(request:Request) {
  return !!request.headers.get("oai-authenticated-user-id");
}
async function readState() {
  const db = env.DB;
  if (!db) throw Error("Database not available");
  await db.prepare("INSERT OR IGNORE INTO care_state (id,payload,revision,updated_at) VALUES (1,?,0,?)").bind(JSON.stringify(seed),new Date().toISOString()).run();
  const row = await db.prepare("SELECT payload, revision, updated_at FROM care_state WHERE id=1").first<{payload:string;revision:number;updated_at:string}>();
  if (!row) throw Error("No care state");
  return {data:JSON.parse(row.payload),revision:row.revision,updatedAt:row.updated_at};
}
export async function GET(request:Request) {
  if (!(await access(request))) return respond({error:"Sign in to access the care hub."},401);
  try {return respond(await readState());} catch {return respond({error:"Care records could not be loaded. Please try again."},503);}
}
export async function PUT(request:Request) {
  if (!(await access(request))) return respond({error:"Sign in to access the care hub."},401);
  const origin=request.headers.get("origin");
  if(origin && origin!==new URL(request.url).origin) return respond({error:"Invalid request."},403);
  try {
    const input=await request.json() as any;
    const {revision,data}=input;
    if(!Number.isInteger(revision)||!data||typeof data!=="object") return respond({error:"Invalid care records."},400);
    for(const section of sections) {
      if(!Array.isArray(data[section.id])||data[section.id].length>2000) return respond({error:"Invalid section."},400);
      for(const row of data[section.id]) {
        if(!row||typeof row.id!=="string"||typeof row.title!=="string"||Object.values(row).some(v=>typeof v!=="string"||v.length>10000)) return respond({error:"Invalid entry."},400);
        if(section.id==="schedules"&&row.cadence){
          if(!["One time","Daily","Weekly"].includes(row.cadence))return respond({error:"Invalid repeat schedule."},400);
          const invalid=shiftValidation(row);if(invalid)return respond({error:invalid},400);
        }
      }
    }
    const payload=JSON.stringify(data);
    if(payload.length>950000) return respond({error:"The tracker is full. Remove old records before adding more."},400);
    const updatedAt=new Date().toISOString();
    const result=await env.DB!.prepare("UPDATE care_state SET payload=?,revision=revision+1,updated_at=? WHERE id=1 AND revision=?").bind(payload,updatedAt,revision).run();
    if(!result.meta.changes) return respond({error:"Someone updated the tracker. Refresh and reapply your change."},409);
    return respond({data,revision:revision+1,updatedAt});
  } catch {return respond({error:"Unable to save. Your changes have not been confirmed."},500);}
}
