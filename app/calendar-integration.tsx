"use client";
import { useEffect, useState } from "react";
import { CalendarDays, ShieldCheck } from "lucide-react";

type Status = {available:boolean;status:string;syncEnabled:false};
export default function CalendarIntegration({householdId}:{householdId:string}) {
  const [status,setStatus]=useState<Status|null>(null);
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const base="/api/households/"+encodeURIComponent(householdId)+"/integrations/google-calendar";
  useEffect(()=>{
    const controller=new AbortController();
    fetch(base,{cache:"no-store",signal:controller.signal}).then(async response=>{
      if(!response.ok) throw new Error();
      const data=await response.json() as Status;
      if(!controller.signal.aborted) setStatus(data);
    }).catch(()=>{if(!controller.signal.aborted) setFailed(true);});
    return ()=>controller.abort();
  },[base]);
  async function change(action:"connect"|"disconnect"){
    setBusy(true);setFailed(false);
    try{
      const response=await fetch(base+"/"+action,{method:"POST",cache:"no-store"});
      if(!response.ok) throw new Error();
      if(action==="connect"){
        const {callback}=await response.json() as {callback:string};
        const target=new URL(callback,window.location.origin);
        if(target.origin!==window.location.origin || target.pathname!=="/api/integrations/google-calendar/callback" || !window.location.hostname.endsWith(".invalid")) throw new Error();
        window.location.assign(target.href);
      }else setStatus(await response.json() as Status);
    }catch{setFailed(true);}
    finally{setBusy(false);}
  }
  return <section className="panel">
    <div className="panel-head"><div><h2>Google Calendar</h2><p>Separate Family Care Schedule for Google Calendar and compatible displays, including AiMOR.</p></div><CalendarDays size={22}/></div>
    <p role="status">{failed?"Calendar settings are unavailable. Refresh the page to try again.":!status?"Checking availability…":!status.available?"Calendar sync is not available yet.":status.status==="connected"?"Test consent recorded. Event publishing is disabled.":status.status==="pending"||status.status==="exchanging"?"Test connection incomplete. Disconnect locally to restart.":"Not connected (mock pilot only)."}</p>
    <div className="notice"><ShieldCheck size={20}/><span>Planned export: caregiver shift times labeled “Care coverage” only. No names, medical appointments, notes, contacts or payment information.</span></div>
    {status?.available&&!failed&&<div className="entry-footer">
      {["not_connected","disabled"].includes(status.status)?<button className="secondary" disabled={busy} onClick={()=>change("connect")}>Simulate connection</button>:<button className="secondary" disabled={busy} onClick={()=>change("disconnect")}>Disconnect locally</button>}
    </div>}
    {status?.available&&<p className="subtle">Test only. Local disconnect does not revoke a Google grant or remove existing Google events. No events are published.</p>}
  </section>;
}
