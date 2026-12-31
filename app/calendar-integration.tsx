"use client";
import { useEffect,useState } from "react";
import { CalendarDays,ShieldCheck } from "lucide-react";

type Status={available:boolean;status:string;syncEnabled:boolean;ready?:boolean;mode?:"mock"|"staging";pending?:number;failed?:number;outcome?:string|null;lastRunAt?:number|null;revocation?:string};
type Action="connect"|"pause"|"resume"|"revoke"|"confirm-revocation";
export default function CalendarIntegration({householdId}:{householdId:string}) {
  const [status,setStatus]=useState<Status|null>(null);
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const base="/api/households/"+encodeURIComponent(householdId)+"/integrations/google-calendar";
  useEffect(()=>{
    const controller=new AbortController();
    fetch(base,{cache:"no-store",signal:controller.signal}).then(async response=>{
      if(!response.ok)throw new Error();
      const data=await response.json() as Status;
      if(!controller.signal.aborted){setStatus(data);setFailed(false);}
    }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[base,refresh]);
  async function change(action:Action){
    setBusy(true);setFailed(false);
    try{
      const response=await fetch(base+"/"+action,{method:"POST",cache:"no-store"});
      if(!response.ok)throw new Error();
      if(action==="connect"){
        const result=await response.json() as {callback?:string;authorizationUrl?:string};
        const target=new URL(result.authorizationUrl??result.callback??"",window.location.origin);
        const mock=target.origin===window.location.origin&&target.pathname==="/api/integrations/google-calendar/callback"&&window.location.hostname.endsWith(".invalid");
        const stage=status?.mode==="staging"&&/^family-care-hub-staging\.[a-z0-9-]+\.workers\.dev$/.test(window.location.hostname)&&target.origin==="https://accounts.google.com"&&target.pathname==="/o/oauth2/v2/auth";
        if(target.username||target.password||(!mock&&!stage))throw new Error();
        window.location.assign(target.href);
      }else setStatus(await response.json() as Status);
    }catch{setFailed(true);}
    finally{setBusy(false);}
  }
  const review=status?.outcome==="review"||!!status?.failed;
  const remotePending=["pending","manual_required"].includes(status?.revocation??"");
  return <section className="panel">
    <div className="panel-head"><div><h2>Google Calendar</h2><p>Separate Family Care Schedule for Google Calendar and compatible displays, including AiMOR.</p></div><CalendarDays size={22}/></div>
    <p role="status">{failed?"Calendar settings could not be updated. The connection may be busy; refresh to retry.":!status?"Checking availability…":!status.available?"Calendar sync is not available yet.":remotePending?"Disconnected locally. Google grant removal requires attention.":review?"Sync requires review. Publishing has stopped.":status.status==="connected"?status.ready?status.syncEnabled?"Synchronization enabled.":"Connected; synchronization paused.":"Calendar setup incomplete. Disconnect and review before reconnecting.":status.status==="pending"||status.status==="exchanging"?"Connection incomplete.":"Not connected."}</p>
    <div className="notice"><ShieldCheck size={20}/><span>Caregiver shift times labeled “Care coverage” only. No names, medical appointments, notes, contacts or payment information.</span></div>
    {status?.available&&<>
      <p className="subtle">{status.mode==="staging"?"Isolated staging — fictional schedules only.":"Mock pilot — no actual Google events."}</p>
      {status.lastRunAt!=null&&<p className="subtle">Last scheduler check: {new Date(status.lastRunAt).toLocaleString()} · {status.outcome}</p>}
      {!!status.pending&&<p>{status.pending} pending synchronization job(s).</p>}
      {remotePending&&<p>Remove the staging app grant in <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">Google Account connections</a> before confirming. A pending revocation may take two minutes before manual confirmation is available.</p>}
      {status.revocation==="confirmed"&&<p>Google accepted the revocation. Previously created calendar events are not deleted automatically.</p>}
      <div className="entry-footer">
        {remotePending?<button className="secondary" disabled={busy} onClick={()=>change("confirm-revocation")}>I removed the Google grant</button>:["not_connected","disabled"].includes(status.status)?<button className="secondary" disabled={busy} onClick={()=>change("connect")}>{status.mode==="staging"?"Connect test Google account":"Simulate connection"}</button>:<>
          {status.ready&&status.syncEnabled&&<button className="secondary" disabled={busy} onClick={()=>change("pause")}>Pause sync</button>}
          {status.ready&&!status.syncEnabled&&!review&&<button className="primary" disabled={busy} onClick={()=>change("resume")}>Enable sync</button>}
          <button className="secondary" disabled={busy} onClick={()=>{if(window.confirm("Disconnect this test calendar and revoke access? Existing Google events will remain."))change("revoke");}}>Disconnect and revoke</button>
        </>}
        <button className="secondary" disabled={busy} onClick={()=>setRefresh(v=>v+1)}>Refresh status</button>
      </div>
    </>}
  </section>;
}
