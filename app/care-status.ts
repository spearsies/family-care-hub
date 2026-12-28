import type { Entry, Section } from "./data";
import { careToday, nextOccurrence } from "./care-calendar";

export function done(status?:string){return ["Done","Completed","Paid","Cancelled","Closed","Agreed","Not a fit"].includes(status||"")}
// Statuses that mean a record is settled even when its date has passed.
const settled:Record<string,string[]>={facilities:["Visited","Shortlisted"]};
export function attention(section:Section,row:Entry,now=careToday()) {
 if(done(row.status))return false;
 if(section.id==="schedules"){
  // Confirmed shifts never need attention. An unconfirmed shift does while it has a date still to come (or no date yet).
  if(row.status&&row.status!=="Needs confirmation")return false;
  return !row.date||!!nextOccurrence(row,now,365);
 }
 const due=section.dateField&&row[section.dateField];
 if(due&&due<=now&&!settled[section.id]?.includes(row.status))return true;
 return ["Needs attention","Needs confirmation","Due","On hold","Open","To schedule","Waiting","Discussing"].includes(row.status);
}
