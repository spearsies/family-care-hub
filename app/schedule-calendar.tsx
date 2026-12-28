"use client";
import { useMemo,useState } from "react";
import { CalendarDays,ChevronLeft,ChevronRight,Download,Plus,AlertCircle } from "lucide-react";
import type { Entry } from "./data";
import { careToday,weekStart,shiftDay,weekShifts,overlaps,calendarFile,googleCalendarUrl,type Occurrence } from "./care-calendar";

const fmtDate=(date:string,options:Intl.DateTimeFormatOptions)=>new Date(date+"T12:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",...options});
const time=(date:Date)=>date.toLocaleTimeString("en-US",{timeZone:"America/Phoenix",hour:"numeric",minute:"2-digit"});
function download(items:Occurrence[],includeName:boolean,filename:string){
 const blob=new Blob([calendarFile(items,includeName)],{type:"text/calendar;charset=utf-8"});
 const url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function ScheduleCalendar({rows,canAdd=true,onAdd,onEdit}:{rows:Entry[];canAdd?:boolean;onAdd:(date:string)=>void;onEdit:(row:Entry)=>void}){
 const [week,setWeek]=useState(()=>weekStart(careToday()));
 const [includeName,setIncludeName]=useState(false);
 const items=useMemo(()=>weekShifts(rows,week),[rows,week]);
 const conflicts=useMemo(()=>overlaps(items),[items]);
 const days=Array.from({length:7},(_,i)=>shiftDay(week,i));
 const emptyDays=days.filter(day=>!items.some(item=>item.date===day||item.endDate===day&&item.row.end!=="00:00")).length;
 return <section className="panel care-calendar" aria-label="Weekly caregiver calendar">
  <div className="calendar-heading"><div><h2><CalendarDays size={22}/> Weekly care calendar</h2><p>Arizona time (MST) · Shared schedule</p></div><div className="week-controls"><button className="icon-btn" aria-label="Previous week" onClick={()=>setWeek(shiftDay(week,-7))}><ChevronLeft size={20}/></button><button className="secondary small" onClick={()=>setWeek(weekStart(careToday()))}>This week</button><button className="icon-btn" aria-label="Next week" onClick={()=>setWeek(shiftDay(week,7))}><ChevronRight size={20}/></button></div></div>
  <div className="calendar-summary"><strong>{fmtDate(week,{month:"long",day:"numeric"})} – {fmtDate(days[6],{month:"long",day:"numeric",year:"numeric"})}</strong><span>{emptyDays} {emptyDays===1?"day":"days"} without a scheduled shift</span></div>
  {conflicts.size>0&&<div className="notice"><AlertCircle size={20}/><span>Some shifts overlap. Check whether this is intentional.</span></div>}
  <div className="week-grid">
   {days.map(day=>{const shifts=items.filter(i=>i.date===day||i.endDate===day&&i.endDate!==i.date&&i.row.end!=="00:00");return <section key={day} className={"care-day"+(day===careToday()?" current-day":"")}><div className="day-label"><strong>{fmtDate(day,{weekday:"short"})}</strong><span>{fmtDate(day,{month:"short",day:"numeric"})}</span></div>{shifts.length?shifts.map(item=><div key={item.key} className={"shift-block "+(item.row.status==="Needs confirmation"?"tentative":"")+(conflicts.has(item.key)?" overlap":"")}><button className="shift-edit" onClick={()=>onEdit(item.row)}><strong>{item.row.title}</strong><span>{item.date!==day?"Overnight until "+time(item.end):time(item.start)+"–"+time(item.end)+(item.endDate!==day?" (next day)":"")}</span><small>{item.row.status||"Needs confirmation"}{conflicts.has(item.key)?" · Overlap":""}</small></button>{item.date===day&&<div className="shift-calendar-links"><a href={googleCalendarUrl(item,includeName)} target="_blank" rel="noopener noreferrer" aria-label={"Open Google Calendar for "+item.row.title}>Google</a><button onClick={()=>download([item],includeName,"care-shift-"+item.date+".ics")}>Apple / .ics</button></div>}</div>):<p className="no-shifts">No shift scheduled</p>}{canAdd&&<button className="secondary small day-add" onClick={()=>onAdd(day)}><Plus size={15}/> Add shift</button>}</section>})}
  </div>
  <div className="calendar-export"><div><h3>Use your own calendar</h3><p>Open a shift in Google Calendar and choose Save, or download an .ics file to import into Apple Calendar, Outlook or Google Calendar. Calendar copies do not automatically update when the hub changes; reimporting can create duplicates.</p><label className="export-check"><input type="checkbox" checked={includeName} onChange={e=>setIncludeName(e.target.checked)}/> Include caregiver names in exported events</label><p className="subtle">Only dates, times and a generic title are shared by default. Handoff notes and other records are never exported.</p></div><div className="export-actions"><button className="primary" disabled={!items.length} onClick={()=>download(items,includeName,"family-care-week-"+week+".ics")}><Download size={18}/> Export week (.ics)</button><a href="https://support.apple.com/en-us/guide/calendar/icl1023/mac" target="_blank" rel="noreferrer">Apple import instructions</a><a href="https://support.google.com/calendar/answer/37118" target="_blank" rel="noreferrer">Google import instructions</a><a href="https://support.apple.com/en-us/guide/iphone/iphc37be2016/ios" target="_blank" rel="noreferrer">Use Google Calendar on iPhone</a></div></div>
 </section>
}
