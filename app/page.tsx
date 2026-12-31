"use client";
import { useEffect, useState, useMemo } from "react";
import { HeartHandshake, LayoutDashboard, CalendarDays, Wallet, ClipboardList, ContactRound, Sparkles, MessagesSquare, Building2, Plus, Search, RefreshCw, Pencil, Trash2, Check, AlertCircle, ShieldCheck, X, Menu, CalendarClock, Users, type LucideIcon } from "lucide-react";
import { sections, sectionById, Entry, Section } from "./data";
import ScheduleCalendar from "./schedule-calendar";
import { shiftValidation, nextOccurrence } from "./care-calendar";
import { done, attention } from "./care-status";
import FamilyAccess from "./family-access";
import * as api from "./care-client";
import { ApiError, type Household, type Role } from "./care-client";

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
type Data=api.Data;
const HOUSEHOLD_KEY="care-household";
type Editing={section:Section,row:Entry,isNew:boolean};
function Badge({status}:{status?:string}) {return status?<span className={"badge "+tone(status)}>{status}</span>:null;}
export default function CareHub(){
 const [data,setData]=useState<Data>({});
 const [versions,setVersions]=useState<Record<string,number>>({});
 const [households,setHouseholds]=useState<Household[]|null>(null);
 const [householdId,setHouseholdId]=useState("");
 const [role,setRole]=useState<Role>("viewer");
 const [updatedAt,setUpdatedAt]=useState("");
 const [page,setPage]=useState("dashboard");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [authRequired,setAuthRequired]=useState(false);
 const [accessOpen,setAccessOpen]=useState(false);
 const [createOpen,setCreateOpen]=useState(false);
 const [newName,setNewName]=useState("");
 const [edit,setEdit]=useState<Editing|null>(null);
 const [query,setQuery]=useState("");
 const [filter,setFilter]=useState("All");
 const [nav,setNav]=useState(false);
 const [remove,setRemove]=useState<{section:string,row:Entry}|null>(null);
 const canWrite=role!=="viewer";
 const household=households?.find(h=>h.id===householdId);
 // Load the person's households, pick the last one used, then load its entries.
 const fetchAll=async(preferred?:string)=>{
  const list=await api.getHouseholds();
  const saved=preferred||window.localStorage.getItem(HOUSEHOLD_KEY)||"";
  const id=list.some(h=>h.id===saved)?saved:list[0]?.id||"";
  const loaded=id?await api.getEntries(id):null;
  return {list,id,loaded};
 };
 const applyAll=({list,id,loaded}:Awaited<ReturnType<typeof fetchAll>>)=>{
  setHouseholds(list);setHouseholdId(id);setAuthRequired(false);
  if(id)window.localStorage.setItem(HOUSEHOLD_KEY,id);
  if(loaded){setData(loaded.data);setVersions(loaded.versions);setRole(loaded.role);setUpdatedAt(loaded.updatedAt);}else{setData({});setVersions({});}
 };
 const loadFailed=(e:unknown)=>{if(e instanceof ApiError&&e.status===401)setAuthRequired(true);setError((e as Error).message);};
 const load=(preferred?:string)=>{setLoading(true);setError("");return fetchAll(preferred).then(applyAll).catch(loadFailed).finally(()=>setLoading(false));};
 // Load once on mount; later reloads go through load().
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{fetchAll().then(applyAll).catch(loadFailed).finally(()=>setLoading(false));},[]);
 useEffect(()=>{if(!message)return;const t=setTimeout(()=>setMessage(""),3500);return()=>clearTimeout(t)},[message]);
 function go(id:string){setPage(id);setQuery("");setFilter("All");setNav(false);window.scrollTo({top:0,behavior:"instant"});}
 function switchHousehold(id:string){if(id==="__new"){setCreateOpen(true);return;}setPage("dashboard");load(id);}
 async function makeHousehold(e:React.FormEvent){e.preventDefault();if(!newName.trim())return;setSaving(true);setError("");try{const h=await api.createHousehold(newName.trim());setNewName("");setCreateOpen(false);await load(h.id);setMessage("Household created");}catch(err){setError((err as Error).message);}finally{setSaving(false);}}
 // Keep one entry in local state in step with what the server holds.
 function putLocal(section:string,row:Entry,version:number){
  setData(d=>({...d,[section]:(d[section]||[]).some(r=>r.id===row.id)?(d[section]||[]).map(r=>r.id===row.id?row:r):[...(d[section]||[]),row]}));
  setVersions(v=>({...v,[row.id]:version}));setUpdatedAt(new Date().toISOString());
 }
 // Save a single entry. Only a change to this same entry by someone else can conflict.
 async function saveEntry(section:string,row:Entry,isNew:boolean,notice:string){
  setSaving(true);setError("");
  try{
   const saved=isNew?await api.createEntry(householdId,section,row):await api.updateEntry(householdId,row,versions[row.id]??1);
   putLocal(section,saved.data,saved.version);setMessage(notice);return true;
  }catch(e){
   if(e instanceof ApiError&&e.status===409&&e.body.entry){const latest=e.body.entry as {data:Entry;version:number};putLocal(section,latest.data,latest.version);}
   setError((e as Error).message);return false;
  }finally{setSaving(false)}
 }
 function start(section:Section,row?:Entry,date?:string){
  setError("");
  const base:Entry={id:"",title:""};
  section.fields.forEach(f=>{if(f.type==="select")base[f.key]=f.options?.[0]||""});
  if(date)base.date=date;
  setEdit({section,row:row?{...row}:base,isNew:!row});
 }
 async function saveEdit(e:React.FormEvent){e.preventDefault();if(!edit||!canWrite||!edit.row.title.trim())return;const {section,row,isNew}=edit;if(section.id==="schedules"){const invalid=shiftValidation(row);if(invalid){setError(invalid);return;}}if(await saveEntry(section.id,row,isNew,isNew?"Entry added":"Changes saved"))setEdit(null);}
 const completeTask=async(row:Entry)=>{
  const repeated=!!row.repeat&&row.repeat!=="One time";
  const modified={...row,status:repeated?"Open":"Done",date:repeated?nextDate(row.date,row.repeat):row.date};
  await saveEntry("tasks",modified,false,repeated?"Task completed. Next due date set.":"Task completed.");
 };
 async function deleteEntry(){
  if(!remove)return;setSaving(true);setError("");
  try{await api.deleteEntry(householdId,remove.row.id,versions[remove.row.id]??1);setData(d=>({...d,[remove.section]:(d[remove.section]||[]).filter(r=>r.id!==remove.row.id)}));setMessage("Entry removed");setRemove(null);}
  catch(e){if(e instanceof ApiError&&e.status===404){setData(d=>({...d,[remove.section]:(d[remove.section]||[]).filter(r=>r.id!==remove.row.id)}));setRemove(null);setMessage("That entry was already removed");}
   else{
    // Show the newer version and close the dialog, so removing it takes a fresh decision.
    if(e instanceof ApiError&&e.status===409&&e.body.entry){const latest=e.body.entry as {data:Entry;version:number};putLocal(remove.section,latest.data,latest.version);setRemove(null);}
    setError((e as Error).message);
   }}
  finally{setSaving(false)}
 }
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
 const isReady=!loading&&!authRequired&&!!householdId&&Object.keys(data).length>0;
 function recordDetails(s:Section,row:Entry){
  const lines=s.fields.filter(f=>!["title","status"].includes(f.key)&&row[f.key]);
  return lines.map(f=>{let val=row[f.key];if(f.type==="date")val=dateText(val);if(f.type==="time")val=timeText(val);if(f.key==="amount")val=Number.isFinite(+val)?new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(+val):val;
  return <div className={"detail "+(f.type==="textarea"?"long":"")} key={f.key}><span>{f.label}</span>{f.type==="url"&&/^https?:\/\//i.test(val)?<a href={val} target="_blank" rel="noreferrer">{val}</a>:<p>{val}</p>}</div>});
 }
 return <div className="shell">
  {nav&&<button className="scrim" aria-label="Close navigation" onClick={()=>setNav(false)}/>}
  <aside className={"sidebar "+(nav?"open":"")}><div className="brand"><span className="brand-icon"><HeartHandshake size={26}/></span><div><strong>Family Care</strong><span>COORDINATION HUB</span></div></div>
   {households&&households.length>0&&<label className="household-switch"><span>Household</span><select aria-label="Choose household" value={householdId} onChange={e=>switchHousehold(e.target.value)}>{households.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}<option value="__new">+ New household…</option></select></label>}
   <div className="nav-label">OVERVIEW</div><button onClick={()=>go("dashboard")} className={"nav-item "+(page==="dashboard"?"active":"")}><LayoutDashboard size={20}/> Dashboard</button>
   <div className="nav-label">DAILY CARE</div>
   {sections.slice(0,6).map(s=>{const Icon=icons[s.id];return <button key={s.id} onClick={()=>go(s.id)} className={"nav-item "+(page===s.id?"active":"")}><Icon size={20}/>{s.label}</button>})}
   <div className="nav-label">LOOKING AHEAD</div>
   {sections.slice(6).map(s=>{const Icon=icons[s.id];return <button key={s.id} onClick={()=>go(s.id)} className={"nav-item "+(page===s.id?"active":"")}><Icon size={20}/>{s.label}</button>})}
   {isReady&&<button onClick={()=>{setAccessOpen(true);setNav(false);}} className="nav-item"><Users size={20}/> Family access</button>}
   <div className="sidebar-footer"><ShieldCheck size={20}/><div><strong>Private family space</strong><span>Keep sensitive documents elsewhere.</span></div></div>
  </aside>
  <main><header className="topbar"><button className="mobile-menu icon-btn" aria-label="Open navigation" onClick={()=>setNav(true)}><Menu size={23}/></button><div className="breadcrumb">{household?.name||"Family Care Hub"} <span>/</span> {section?.label||"Overview"}</div><div className="topbar-right"><form method="post" action="/auth/sign-out"><button className="secondary small" type="submit">Sign out</button></form><span className="date-today">{dateText(today())}</span><button className="icon-btn" onClick={()=>load()} disabled={loading||saving} title="Refresh records" aria-label="Refresh records"><RefreshCw size={19}/></button></div></header>
  <div className="content">
   <div className="page-header"><div><div className="eyebrow"><span className="tiny-dot"/> FAMILY COORDINATION</div><h1>{section?.label||"Care, together."}</h1><p>{section?.description||"A simple home for daily care, family decisions and what comes next."}</p></div>{section&&isReady&&canWrite&&<button className="primary" onClick={()=>start(section)}><Plus size={19}/> Add {section.singular}</button>}</div>
   {error&&<div className="banner error" role="alert"><AlertCircle size={21}/><div>{error}{authRequired&&<p><a href="/auth/sign-in" target="_top">Sign in to continue</a></p>}</div><button onClick={()=>load()} className="secondary" disabled={loading||saving}>Retry</button></div>}
   {message&&<div className="toast" role="status"><Check size={18}/>{message}</div>}
   {!loading&&!authRequired&&households&&households.length===0&&<section className="panel empty"><span className="empty-icon"><HeartHandshake size={32}/></span><h2>Set up your household</h2><p>Name your household to start. You&apos;ll be its owner and can invite family members after.</p><p className="subtle">By creating a household you agree to the <a href="/terms">Terms of Service</a> and <a href="/privacy">Privacy Policy</a>.</p><form className="member-add" onSubmit={makeHousehold}><label>Household name<input value={newName} maxLength={80} onChange={e=>setNewName(e.target.value)} placeholder="e.g. The Garcia family" required/></label><button className="primary" disabled={saving||!newName.trim()}><Plus size={18}/> Create household</button></form></section>}
   {!canWrite&&isReady&&<div className="notice"><ShieldCheck size={20}/><span>You have view-only access to this household.</span></div>}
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
    {section.id==="schedules"&&<ScheduleCalendar rows={data.schedules||[]} canAdd={canWrite} onAdd={date=>start(section,undefined,date)} onEdit={row=>start(section,row)}/>}
    {section.id==="payments"&&<div className="notice"><ShieldCheck size={21}/><span>Weekly payments only. Avoid storing bank details, account numbers or payment credentials. Amounts are optional.</span></div>}
    {section.id==="facilities"&&<div className="notice"><Building2 size={21}/><span>Compare care type, safety and staffing, engagement, location, estimated costs, availability and your impressions after visits.</span></div>}
    {section.id==="decisions"&&<div className="notice"><ShieldCheck size={21}/><span>Use this for next steps and family agreements, not legal documents or account information.</span></div>}
    <div className="list-tools"><div className="search"><Search size={19}/><input aria-label="Search entries" value={query} onChange={e=>setQuery(e.target.value)} placeholder={"Search "+section.label.toLowerCase()}/></div><select aria-label="Filter status" value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option><option>Needs attention</option>{(section.fields.find(f=>f.key==="status")?.options||[]).filter(x=>x!=="Needs attention").map(x=><option key={x}>{x}</option>)}</select><span className="result-count">{visible.length} {visible.length===1?"entry":"entries"}</span></div>
    {visible.length? <div className="entry-grid">{visible.map(row=><article className="entry" key={row.id}><div className="entry-top"><div className="entry-icon">{(()=>{const Icon=icons[section.id];return <Icon size={20}/>})()}</div><Badge status={row.status}/></div><h2>{row.title}</h2><div className="details">{recordDetails(section,row)}{!section.fields.some(f=>!["title","status"].includes(f.key)&&row[f.key])&&<p className="subtle">No additional details yet.</p>}</div><div className="entry-footer">{canWrite&&section.id==="tasks"&&!done(row.status)&&<button className="secondary small" disabled={saving} onClick={()=>completeTask(row)}><Check size={17}/> Complete</button>}<button className="secondary small" onClick={()=>start(section,row)}><Pencil size={16}/> {canWrite?"Edit":"View"}</button>{canWrite&&<button className="icon-btn danger" aria-label={"Delete "+row.title} title="Delete entry" onClick={()=>setRemove({section:section.id,row})}><Trash2 size={18}/></button>}</div></article>)}</div>:<div className="empty panel"><span className="empty-icon">{(()=>{const Icon=icons[section.id];return <Icon size={32}/>})()}</span><h2>{query||filter!=="All"?"No matching entries":"Nothing added yet"}</h2><p>{query||filter!=="All"?"Try changing your filters.":section.id==="facilities"?"Add the first facility or community you want to look into.":"Add an entry when you have information to track."}</p>{(canWrite||query||filter!=="All")&&<button className="primary" onClick={()=>{if(query||filter!=="All"){setQuery("");setFilter("All")}else start(section)}}>{query||filter!=="All"?"Clear filters":<><Plus size={18}/> Add {section.singular}</>}</button>}</div>}
   </>)}
   {isReady&&<footer className="content-footer"><ShieldCheck size={16}/> Private family coordination · Keep medical records, banking credentials and legal documents elsewhere. <span>Last saved {updatedAt?new Date(updatedAt).toLocaleDateString("en-US",{month:"short",day:"numeric"}):"—"}</span></footer>}
   <p className="legal-footer"><a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a></p>
  </div></main>
  {edit&&<div className="modal-backdrop" onClick={()=>!saving&&setEdit(null)}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="editor-title" onClick={e=>e.stopPropagation()}><header><div><h2 id="editor-title">{edit.isNew?"Add":canWrite?"Edit":"View"} {edit.section.singular}</h2><p>Only include what the family needs to know.</p></div><button className="icon-btn" aria-label="Close editor" onClick={()=>setEdit(null)} disabled={saving}><X size={22}/></button></header><form onSubmit={saveEdit}><div className="form-body">{error&&<div className="banner error" role="alert">{error}<button type="button" className="secondary" onClick={()=>load()} disabled={loading||saving}>Refresh</button></div>}{edit.section.fields.map(f=><label className={f.type==="textarea"||f.key==="title"?"wide":""} key={f.key}>{f.label}{f.required&&<span className="required"> *</span>}{f.type==="textarea"?<textarea rows={3} placeholder={f.placeholder} value={edit.row[f.key]||""} onChange={e=>setEdit({...edit,row:{...edit.row,[f.key]:e.target.value}})}/>:f.type==="select"?<select value={edit.row[f.key]||f.options?.[0]} onChange={e=>setEdit({...edit,row:{...edit.row,[f.key]:e.target.value}})}>{f.options?.map(o=><option key={o}>{o}</option>)}</select>:<input type={f.type||"text"} min={f.type==="number"?"0":undefined} step={f.type==="number"?"0.01":undefined} required={f.required} placeholder={f.placeholder} value={edit.row[f.key]||""} onChange={e=>setEdit({...edit,row:{...edit.row,[f.key]:e.target.value}})}/>}</label>)}{edit.section.id==="schedules"&&<p className="wide subtle">End times before start times count as overnight shifts. Daily or weekly repeats are calculated from the first date; edit the series to change its pattern.</p>}</div><div className="modal-footer"><button type="button" className="secondary" onClick={()=>setEdit(null)} disabled={saving}>Cancel</button>{canWrite&&<button type="submit" className="primary" disabled={saving||loading}>{saving?"Saving…":"Save entry"}</button>}</div></form></section></div>}
  {accessOpen&&household&&<FamilyAccess householdId={household.id} householdName={household.name} onClose={()=>setAccessOpen(false)} onLeft={()=>{setAccessOpen(false);window.localStorage.removeItem(HOUSEHOLD_KEY);load();}}/>}
  {createOpen&&<div className="modal-backdrop" onClick={()=>!saving&&setCreateOpen(false)}><section className="modal confirm" role="dialog" aria-modal="true" aria-labelledby="create-title" onClick={e=>e.stopPropagation()}><header><h2 id="create-title">New household</h2><button className="icon-btn" aria-label="Close" onClick={()=>setCreateOpen(false)}><X/></button></header><form className="form-body" onSubmit={makeHousehold}>{error&&<div className="banner error wide" role="alert">{error}</div>}<label className="wide">Household name<input value={newName} maxLength={80} onChange={e=>setNewName(e.target.value)} required/></label><div className="modal-footer wide"><button type="button" className="secondary" onClick={()=>setCreateOpen(false)}>Cancel</button><button className="primary" disabled={saving||!newName.trim()}>{saving?"Creating…":"Create household"}</button></div></form></section></div>}
  {remove&&<div className="modal-backdrop" onClick={()=>!saving&&setRemove(null)}><section className="modal confirm" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><header><h2>Remove this entry?</h2><button className="icon-btn" aria-label="Close" onClick={()=>setRemove(null)}><X/></button></header><p className="confirm-copy">“{remove.row.title}” will be removed from the shared tracker.</p>{error&&<p className="confirm-copy">{error}</p>}<div className="modal-footer"><button className="secondary" onClick={()=>setRemove(null)}>Cancel</button><button className="delete-button" disabled={saving} onClick={deleteEntry}>{saving?"Removing…":"Remove entry"}</button></div></section></div>}
 </div>
}
