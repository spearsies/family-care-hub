"use client";
import { useEffect, useState, useMemo } from "react";
import { HeartHandshake, LayoutDashboard, CalendarDays, Wallet, ClipboardList, ContactRound, Sparkles, MessagesSquare, Building2, Plus, Search, RefreshCw, Pencil, Trash2, Check, AlertCircle, ShieldCheck, X, Menu, CalendarClock, Users, type LucideIcon } from "lucide-react";
import { sections, sectionById, Entry, Section } from "./data";
import ScheduleCalendar from "./schedule-calendar";
import { shiftValidation, nextOccurrence } from "./care-calendar";
import { done, attention } from "./care-status";
import FamilyAccess from "./family-access";

const icons:Record<string,LucideIcon>={dashboard:LayoutDashboard,schedules:CalendarDays,payments:Wallet,appointments:CalendarClock,tasks:ClipboardList,contacts:ContactRound,engagement:Sparkles,decisions:MessagesSquare,facilities:Building2};
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Phoenix",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
function dateText(date?:string) {if(!date)return "Date not set"; const d=new Date(date+"T12:00:00"); return Number.isNaN(+d)?date:d.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});}
function timeText(time?:string) {if(!time)return "";const [h,m]=time.split(":").map(Number);return (h%12||12)+":"+String(m).padStart(2,"0")+(h>=12?" PM":" AM");}
function nextDate(current:string,repeat:string) {
 let d=new Date((current||today())+"T12:00:00");
 if(Number.isNaN(+d))d=new Date(today()+"T12:00:00");
 const now=new Date(today()+"T12:00:00");
 do {if(repeat==="Monthly"){const day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+1);const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(day,last));}else d.setDate(d.getDate()+(repeat==="Weekly"?7:1));}while(d<=now);
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
function tone(status?:string){if(["Confirmed","Completed","Paid","Done","Agreed","Works well","Shortlisted"].includes(status||""))return "good";if(["Needs attention","Due","Needs confirmation","On hold","Open","To schedule"].includes(status||""))return "warn";if(["Cancelled","Closed","Not a fit","Not a good fit"].includes(status||""))return "muted";return "neutral";}
type Data=Record<string,Entry[]>;
type CareResponse={data:Data;revision:number;updatedAt:string;error?:string};
// Read a JSON body, turning an HTML error page into a readable message.
async function readJson<T>(res:Response):Promise<Partial<T>&{error?:string}>{try{return await res.json() as Partial<T>&{error?:string};}catch{return {error:res.ok?"Unexpected response from the server.":"The server returned an error ("+res.status+")."} as Partial<T>&{error?:string};}}
const fetchCare=async()=>{const res=await fetch("/api/care",{cache:"no-store"});return {res,json:await readJson<CareResponse>(res)};};
type Editing={section:Section,row:Entry,isNew:boolean};
function Badge({status}:{status?:string}) {return status?<span className={"badge "+tone(status)}>{status}</span>:null;}
export default function CareHub(){
 const [data,setData]=useState<Data>({});
 const [revision,setRevision]=useState(0);
 const [updatedAt,setUpdatedAt]=useState("");
 const [page,setPage]=useState("dashboard");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [authRequired,setAuthRequired]=useState(false);
 const [accessDenied,setAccessDenied]=useState(false);
 const [accessOpen,setAccessOpen]=useState(false);
 const [edit,setEdit]=useState<Editing|null>(null);
 const [query,setQuery]=useState("");
 const [filter,setFilter]=useState("All");
 const [nav,setNav]=useState(false);
 const [remove,setRemove]=useState<{section:string,row:Entry}|null>(null);
 const applyState=({res,json}:Awaited<ReturnType<typeof fetchCare>>)=>{if(!res.ok){setAuthRequired(res.status===401);setAccessDenied(res.status===403);throw Error(json.error||"Unable to load");}setData(json.data??{});setRevision(json.revision??0);setUpdatedAt(json.updatedAt??"");setAuthRequired(false);setAccessDenied(false);};
 const loadFailed=(e:unknown)=>setError((e as Error).message);
 const load=()=>{setLoading(true);setError("");return fetchCare().then(applyState).catch(loadFailed).finally(()=>setLoading(false));};
 useEffect(()=>{fetchCare().then(applyState).catch(loadFailed).finally(()=>setLoading(false));},[]);
 useEffect(()=>{if(!message)return;const t=setTimeout(()=>setMessage(""),3500);return()=>clearTimeout(t)},[message]);
 function go(id:string){setPage(id);setQuery("");setFilter("All");setNav(false);window.scrollTo({top:0,behavior:"instant"});}
 async function save(next:Data,notice="Saved"){
  setSaving(true);setError("");
  try{const r=await fetch("/api/care",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({data:next,revision})});const j=await readJson<CareResponse>(r);if(!r.ok)throw Error(j.error||"Could not save");setData(j.data??{});setRevision(j.revision??0);setUpdatedAt(j.updatedAt??"");setMessage(notice);return true;}catch(e){setError((e as Error).message);return false;}finally{setSaving(false)}
 }
 function start(section:Section,row?:Entry,date?:string){
  setError("");
  const base:Entry={id:crypto.randomUUID(),title:""};
  section.fields.forEach(f=>{if(f.type==="select")base[f.key]=f.options?.[0]||""});
  if(date)base.date=date;
  setEdit({section,row:row?{...row}:base,isNew:!row});
 }
 async function saveEdit(e:React.FormEvent){e.preventDefault();if(!edit||!edit.row.title.trim())return;const {section,row,isNew}=edit;if(section.id==="schedules"){const invalid=shiftValidation(row);if(invalid){setError(invalid);return;}}const next={...data,[section.id]:isNew?[...(data[section.id]||[]),row]:(data[section.id]||[]).map(r=>r.id===row.id?row:r)};if(await save(next,isNew?"Entry added":"Changes saved"))setEdit(null);}
 const completeTask=async(row:Entry)=>{
  const repeated=!!row.repeat&&row.repeat!=="One time";
  const modified={...row,status:repeated?"Open":"Done",date:repeated?nextDate(row.date,row.repeat):row.date};
  await save({...data,tasks:(data.tasks||[]).map(r=>r.id===row.id?modified:r)},repeated?"Task completed. Next due date set.":"Task completed.");
 };
 async function deleteEntry(){if(!remove)return;if(await save({...data,[remove.section]:data[remove.section].filter(r=>r.id!==remove.row.id)},"Entry removed"))setRemove(null);}
 const all=useMemo(()=>sections.flatMap(s=>(data[s.id]||[]).map(row=>({section:s,row}))),[data]);
 const alerts=all.filter(({section,row})=>attention(section,row)).sort((a,b)=>((a.row.date||"9999").localeCompare(b.row.date||"9999")));
 const upcoming=all.flatMap(({section,row})=>{
  if(!["schedules","appointments","payments","tasks"].includes(section.id)||done(row.status))return [];
  // Repeating shifts show their next occurrence, not the date the series started.
  if(section.id==="schedules"){const next=nextOccurrence(row,today());return next?[{section,row,date:next.date}]:[];}
  return row.date&&row.date>=today()?[{section,row,date:row.date}]:[];
 }).sort((a,b)=>a.date.localeCompare(b.date));
 const openTasks=(data.tasks||[]).filter(r=>!done(r.status));
 const pendingPayments=(data.payments||[]).filter(r=>!done(r.status));
 const facilities=data.facilities||[];
 const section=sectionById(page);
 const visible=section?(data[page]||[]).filter(row=>(filter==="All"||filter==="Needs attention"&&attention(section,row)||row.status===filter)&&(!query||Object.values(row).join(" ").toLowerCase().includes(query.toLowerCase()))).sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999")):[];
 const isReady=!loading&&!authRequired&&Object.keys(data).length>0;
 function recordDetails(s:Section,row:Entry){
  const lines=s.fields.filter(f=>!["title","status"].includes(f.key)&&row[f.key]);
  return lines.map(f=>{let val=row[f.key];if(f.type==="date")val=dateText(val);if(f.type==="time")val=timeText(val);if(f.key==="amount")val=Number.isFinite(+val)?new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(+val):val;
  return <div className={"detail "+(f.type==="textarea"?"long":"")} key={f.key}><span>{f.label}</span>{f.type==="url"&&/^https?:\/\//i.test(val)?<a href={val} target="_blank" rel="noreferrer">{val}</a>:<p>{val}</p>}</div>});
 }
 return <div className="shell">
  {nav&&<button className="scrim" aria-label="Close navigation" onClick={()=>setNav(false)}/>}
  <aside className={"sidebar "+(nav?"open":"")}><div className="brand"><span className="brand-icon"><HeartHandshake size={26}/></span><div><strong>Family Care</strong><span>COORDINATION HUB</span></div></div>
   <div className="nav-label">OVERVIEW</div><button onClick={()=>go("dashboard")} className={"nav-item "+(page==="dashboard"?"active":"")}><LayoutDashboard size={20}/> Dashboard</button>
   <div className="nav-label">DAILY CARE</div>
   {sections.slice(0,6).map(s=>{const Icon=icons[s.id];return <button key={s.id} onClick={()=>go(s.id)} className={"nav-item "+(page===s.id?"active":"")}><Icon size={20}/>{s.label}</button>})}
   <div className="nav-label">LOOKING AHEAD</div>
   {sections.slice(6).map(s=>{const Icon=icons[s.id];return <button key={s.id} onClick={()=>go(s.id)} className={"nav-item "+(page===s.id?"active":"")}><Icon size={20}/>{s.label}</button>})}
   {isReady&&<button onClick={()=>{setAccessOpen(true);setNav(false);}} className="nav-item"><Users size={20}/> Family access</button>}
   <div className="sidebar-footer"><ShieldCheck size={20}/><div><strong>Private family space</strong><span>Keep sensitive documents elsewhere.</span></div></div>
  </aside>
  <main><header className="topbar"><button className="mobile-menu icon-btn" aria-label="Open navigation" onClick={()=>setNav(true)}><Menu size={23}/></button><div className="breadcrumb">Family Care Hub <span>/</span> {section?.label||"Overview"}</div><div className="topbar-right"><span className="date-today">{dateText(today())}</span><button className="icon-btn" onClick={load} disabled={loading||saving} title="Refresh records" aria-label="Refresh records"><RefreshCw size={19}/></button></div></header>
  <div className="content">
   <div className="page-header"><div><div className="eyebrow"><span className="tiny-dot"/> FAMILY COORDINATION</div><h1>{section?.label||"Care, together."}</h1><p>{section?.description||"A simple home for daily care, family decisions and what comes next."}</p></div>{section&&isReady&&<button className="primary" onClick={()=>start(section)}><Plus size={19}/> Add {section.singular}</button>}</div>
   {error&&<div className="banner error" role="alert"><AlertCircle size={21}/><div>{error}{authRequired&&<p><a href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in to continue</a></p>}{accessDenied&&<p>Ask the family member who set up the hub to add your email under Family access.</p>}</div><button onClick={load} className="secondary" disabled={loading||saving}>Retry</button></div>}
   {message&&<div className="toast" role="status"><Check size={18}/>{message}</div>}
   {loading&&!isReady?<div className="empty"><RefreshCw size={25}/> Loading family care records…</div>:isReady&&(page==="dashboard"?<>
    <div className="context-card"><div className="context-mark"><HeartHandshake size={27}/></div><div><h2>Current care arrangement</h2><p>Use this space to organize care and keep the family informed.</p><p className="subtle">Add care shifts, appointments and next steps in the appropriate section.</p></div><button className="text-button" onClick={()=>go("decisions")}>Family decisions</button></div>
    <div className="stats">
     {[{label:"Needs attention",value:alerts.length,icon:AlertCircle,tone:"amber",onClick:()=>document.getElementById("attention")?.scrollIntoView({behavior:"smooth"})},{label:"Open care tasks",value:openTasks.length,icon:ClipboardList,tone:"teal",onClick:()=>go("tasks")},{label:"Payments to confirm",value:pendingPayments.length,icon:Wallet,tone:"blue",onClick:()=>go("payments")},{label:"Facilities researched",value:facilities.length,icon:Building2,tone:"violet",onClick:()=>go("facilities")}].map(s=><button key={s.label} onClick={s.onClick} className="stat"><div className={"stat-icon "+s.tone}><s.icon size={21}/></div><span>{s.label}</span><strong>{s.value}</strong></button>)}
    </div>
    <div className="dashboard-grid">
     <section className="panel" id="attention"><div className="panel-head"><div><h2>Needs attention</h2><p>Open items and outstanding confirmations</p></div><span className="count">{alerts.length}</span></div>
      {alerts.length? <div className="attention-list">{alerts.map(({section:s,row})=>{const Icon=icons[s.id];return <button className="attention-row" key={row.id} onClick={()=>start(s,row)}><span className="item-icon"><Icon size={19}/></span><span className="item-main"><strong>{row.title}</strong><span>{s.label}{row.owner?" · "+row.owner:""}{row.date?" · "+dateText(row.date):""}</span></span><Badge status={row.status}/><Pencil size={15}/></button>})}</div>:<div className="empty compact"><Check size={24}/> Nothing needs attention right now.</div>}
     </section>
     <div className="side-panels"><section className="panel"><div className="panel-head"><div><h2>Upcoming</h2><p>Scheduled events and due dates</p></div><CalendarDays size={21}/></div>
      {upcoming.length?upcoming.slice(0,6).map(({section:s,row,date})=><button key={row.id} className="upcoming-row" onClick={()=>start(s,row)}><span className="calendar-date"><b>{new Date(date+"T12:00:00").getDate()}</b><small>{new Date(date+"T12:00:00").toLocaleDateString("en-US",{month:"short"})}</small></span><div><strong>{row.title}</strong><p>{s.label}</p></div></button>):<div className="empty compact"><CalendarDays size={25}/><p>No dates entered yet.</p><button className="secondary" onClick={()=>start(sectionById("appointments")!)}>Add appointment</button></div>}
      <button className="panel-link" onClick={()=>go("schedules")}>View caregiver schedule</button></section>
      <section className="panel"><div className="panel-head"><div><h2>Meaningful moments</h2><p>Ideas for meaningful engagement</p></div><Sparkles size={21}/></div>{(data.engagement||[]).slice(0,3).map(r=><button className="activity-row" key={r.id} onClick={()=>start(sectionById("engagement")!,r)}><span className="activity-dot"/><span><strong>{r.title}</strong><p>{r.timing||r.status}</p></span></button>)}<button className="panel-link" onClick={()=>go("engagement")}>See engagement ideas</button></section>
      <section className="panel planning"><Building2 size={26}/><h2>Explore future care</h2><p>Research options, arrange visits, compare care services and record questions before making a decision.</p><button className="secondary" onClick={()=>go("facilities")}>Care facility research</button></section>
     </div>
    </div>
   </>:section&&<>
    {section.id==="schedules"&&<ScheduleCalendar rows={data.schedules||[]} onAdd={date=>start(section,undefined,date)} onEdit={row=>start(section,row)}/>}
    {section.id==="payments"&&<div className="notice"><ShieldCheck size={21}/><span>Weekly payments only. Avoid storing bank details, account numbers or payment credentials. Amounts are optional.</span></div>}
    {section.id==="facilities"&&<div className="notice"><Building2 size={21}/><span>Compare care type, safety and staffing, engagement, location, estimated costs, availability and your impressions after visits.</span></div>}
    {section.id==="decisions"&&<div className="notice"><ShieldCheck size={21}/><span>Use this for next steps and family agreements, not legal documents or account information.</span></div>}
    <div className="list-tools"><div className="search"><Search size={19}/><input aria-label="Search entries" value={query} onChange={e=>setQuery(e.target.value)} placeholder={"Search "+section.label.toLowerCase()}/></div><select aria-label="Filter status" value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option><option>Needs attention</option>{(section.fields.find(f=>f.key==="status")?.options||[]).filter(x=>x!=="Needs attention").map(x=><option key={x}>{x}</option>)}</select><span className="result-count">{visible.length} {visible.length===1?"entry":"entries"}</span></div>
    {visible.length? <div className="entry-grid">{visible.map(row=><article className="entry" key={row.id}><div className="entry-top"><div className="entry-icon">{(()=>{const Icon=icons[section.id];return <Icon size={20}/>})()}</div><Badge status={row.status}/></div><h2>{row.title}</h2><div className="details">{recordDetails(section,row)}{!section.fields.some(f=>!["title","status"].includes(f.key)&&row[f.key])&&<p className="subtle">No additional details yet.</p>}</div><div className="entry-footer">{section.id==="tasks"&&!done(row.status)&&<button className="secondary small" disabled={saving} onClick={()=>completeTask(row)}><Check size={17}/> Complete</button>}<button className="secondary small" onClick={()=>start(section,row)}><Pencil size={16}/> Edit</button><button className="icon-btn danger" aria-label={"Delete "+row.title} title="Delete entry" onClick={()=>setRemove({section:section.id,row})}><Trash2 size={18}/></button></div></article>)}</div>:<div className="empty panel"><span className="empty-icon">{(()=>{const Icon=icons[section.id];return <Icon size={32}/>})()}</span><h2>{query||filter!=="All"?"No matching entries":"Nothing added yet"}</h2><p>{query||filter!=="All"?"Try changing your filters.":section.id==="facilities"?"Add the first facility or community you want to look into.":"Add an entry when you have information to track."}</p><button className="primary" onClick={()=>{if(query||filter!=="All"){setQuery("");setFilter("All")}else start(section)}}>{query||filter!=="All"?"Clear filters":<><Plus size={18}/> Add {section.singular}</>}</button></div>}
   </>)}
   {isReady&&<footer className="content-footer"><ShieldCheck size={16}/> Private family coordination · Keep medical records, banking credentials and legal documents elsewhere. <span>Last saved {updatedAt?new Date(updatedAt).toLocaleDateString("en-US",{month:"short",day:"numeric"}):"—"}</span></footer>}
  </div></main>
  {edit&&<div className="modal-backdrop" onClick={()=>!saving&&setEdit(null)}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="editor-title" onClick={e=>e.stopPropagation()}><header><div><h2 id="editor-title">{edit.isNew?"Add":"Edit"} {edit.section.singular}</h2><p>Only include what the family needs to know.</p></div><button className="icon-btn" aria-label="Close editor" onClick={()=>setEdit(null)} disabled={saving}><X size={22}/></button></header><form onSubmit={saveEdit}><div className="form-body">{error&&<div className="banner error" role="alert">{error}<button type="button" className="secondary" onClick={load} disabled={loading||saving}>Refresh</button></div>}{edit.section.fields.map(f=><label className={f.type==="textarea"||f.key==="title"?"wide":""} key={f.key}>{f.label}{f.required&&<span className="required"> *</span>}{f.type==="textarea"?<textarea rows={3} placeholder={f.placeholder} value={edit.row[f.key]||""} onChange={e=>setEdit({...edit,row:{...edit.row,[f.key]:e.target.value}})}/>:f.type==="select"?<select value={edit.row[f.key]||f.options?.[0]} onChange={e=>setEdit({...edit,row:{...edit.row,[f.key]:e.target.value}})}>{f.options?.map(o=><option key={o}>{o}</option>)}</select>:<input type={f.type||"text"} min={f.type==="number"?"0":undefined} step={f.type==="number"?"0.01":undefined} required={f.required} placeholder={f.placeholder} value={edit.row[f.key]||""} onChange={e=>setEdit({...edit,row:{...edit.row,[f.key]:e.target.value}})}/>}</label>)}{edit.section.id==="schedules"&&<p className="wide subtle">End times before start times count as overnight shifts. Daily or weekly repeats are calculated from the first date; edit the series to change its pattern.</p>}</div><div className="modal-footer"><button type="button" className="secondary" onClick={()=>setEdit(null)} disabled={saving}>Cancel</button><button type="submit" className="primary" disabled={saving||loading}>{saving?"Saving…":"Save entry"}</button></div></form></section></div>}
  {accessOpen&&<FamilyAccess onClose={()=>setAccessOpen(false)}/>}
  {remove&&<div className="modal-backdrop" onClick={()=>!saving&&setRemove(null)}><section className="modal confirm" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><header><h2>Remove this entry?</h2><button className="icon-btn" aria-label="Close" onClick={()=>setRemove(null)}><X/></button></header><p className="confirm-copy">“{remove.row.title}” will be removed from the shared tracker.</p>{error&&<p className="confirm-copy">{error}</p>}<div className="modal-footer"><button className="secondary" onClick={()=>setRemove(null)}>Cancel</button><button className="delete-button" disabled={saving} onClick={deleteEntry}>{saving?"Removing…":"Remove entry"}</button></div></section></div>}
 </div>
}
