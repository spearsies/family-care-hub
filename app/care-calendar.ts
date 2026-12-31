import type { Entry } from "./data";

const DAY = 86400000;
export const timezone = "America/Phoenix";
export const careToday = () => new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export function shiftDay(date:string,offset:number):string {
  return new Date(Date.parse(date+"T12:00:00Z")+offset*DAY).toISOString().slice(0,10);
}
export function weekStart(date:string):string {
  const weekday=new Date(date+"T12:00:00Z").getUTCDay();
  return shiftDay(date,-((weekday+6)%7));
}
export function validDate(value:string):boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+"T12:00:00Z"))&&new Date(value+"T12:00:00Z").toISOString().slice(0,10)===value;
}
const validTime=(value:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export function shiftValidation(row:Entry):string {
  if(!row.date&&!row.start&&!row.end) return "";
  if(!validDate(row.date||"")||!validTime(row.start||"")||!validTime(row.end||""))return "Enter a valid date, start time and end time to schedule coverage.";
  if(row.start===row.end)return "Start and end times must be different.";
  if(row.cadence==="Weekly"||row.cadence==="Daily") {
    if(row.repeatUntil && (!validDate(row.repeatUntil)||row.repeatUntil<row.date))return "The repeat end date must be on or after the first shift.";
  }
  return "";
}
export type Occurrence={row:Entry;date:string;endDate:string;start:Date;end:Date;key:string};
export function occurrence(row:Entry,date:string):Occurrence|null{
  if(row.status==="Cancelled"||!row.date||!row.start||!row.end||shiftValidation(row))return null;
  const delta=Math.round((Date.parse(date+"T12:00:00Z")-Date.parse(row.date+"T12:00:00Z"))/DAY);
  if(delta<0||(row.repeatUntil&&date>row.repeatUntil))return null;
  // Historical free-text recurrence is not inferred.
  if(delta&&row.cadence!=="Daily"&&!(row.cadence==="Weekly"&&delta%7===0))return null;
  const endDate=row.end<row.start?shiftDay(date,1):date;
  // Phoenix observes UTC-07:00 year-round.
  const start=new Date(date+"T"+row.start+":00-07:00");
  const end=new Date(endDate+"T"+row.end+":00-07:00");
  return {row,date,endDate,start,end,key:row.id+"-"+date};
}
// Shifts on the `days` days starting at `from`, soonest first.
export function shiftsBetween(rows:Entry[],from:string,days:number):Occurrence[]{
  const list:Occurrence[]=[];
  // Include a preceding overnight shift if it spans into the range.
  for(let i=-1;i<days;i++) {
    const day=shiftDay(from,i);
    for(const row of rows){const item=occurrence(row,day);if(item&&(i>=0||item.endDate===from&&row.end!=="00:00"))list.push(item);}
  }
  return list.sort((a,b)=>+a.start-+b.start||a.key.localeCompare(b.key));
}
export const weekShifts=(rows:Entry[],week:string):Occurrence[]=>shiftsBetween(rows,week,7);
export function overlaps(items:Occurrence[]):Set<string>{
  const result=new Set<string>();
  for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length&&+items[j].start<+items[i].end;j++) {
    if(+items[i].start<+items[j].end){result.add(items[i].key);result.add(items[j].key);}
  }
  return result;
}
export function titleFor(item:Occurrence,includeName:boolean):string {
  return "Care coverage"+(includeName?" — "+item.row.title:"")+(item.row.status==="Needs confirmation"?" (tentative)":"");
}
export const utcStamp=(date:Date)=>date.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
const esc=(value:string)=>value.replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r/g,"\\n");
function fold(line:string):string {
  const encoder=new TextEncoder();
  let output="", bytes=0;
  for (const c of line) {const len=encoder.encode(c).length;if(bytes+len>75){output+="\r\n ";bytes=1;}output+=c;bytes+=len;}
  return output;
}
export function calendarFile(items:Occurrence[],includeName:boolean,now=new Date()):string {
  const safeUid=(value:string)=>value.replace(/[^a-zA-Z0-9_-]/g,"_");
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Family Care Hub//Care Schedule//EN","CALSCALE:GREGORIAN","METHOD:PUBLISH"];
  for(const item of items)lines.push("BEGIN:VEVENT","UID:"+safeUid(item.key)+"@family-care-hub","DTSTAMP:"+utcStamp(now),"DTSTART:"+utcStamp(item.start),"DTEND:"+utcStamp(item.end),"SUMMARY:"+esc(titleFor(item,includeName)),"CLASS:PRIVATE","STATUS:"+(item.row.status==="Needs confirmation"?"TENTATIVE":"CONFIRMED"),"END:VEVENT");
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n")+"\r\n";
}
export function googleCalendarUrl(item:Occurrence,includeName:boolean):string {
  const params=new URLSearchParams({action:"TEMPLATE",text:titleFor(item,includeName),dates:utcStamp(item.start)+"/"+utcStamp(item.end),ctz:timezone});
  return "https://calendar.google.com/calendar/render?"+params.toString();
}
// The first occurrence of a shift on or after `from`, looking ahead `horizon` days.
export function nextOccurrence(row:Entry,from:string,horizon=60):Occurrence|null{
  if(!row.date||row.status==="Cancelled")return null;
  const startAt=row.date>from?row.date:from;
  const gap=Math.round((Date.parse(startAt+"T12:00:00Z")-Date.parse(from+"T12:00:00Z"))/DAY);
  for(let i=0;i+gap<=horizon;i++){const item=occurrence(row,shiftDay(startAt,i));if(item)return item;}
  return null;
}
