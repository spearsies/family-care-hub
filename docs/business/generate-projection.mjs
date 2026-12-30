// Regenerate the planning forecast from the adjacent assumptions JSON.
import { readFileSync, writeFileSync } from "node:fs";
const project = (a)=>{let monthly=[],annual=[];for(const [scenario,s] of Object.entries(a.scenarios)){let end=0,cash=0,min=0;for(let y=0;y<3;y++){let rows=[];for(let m=0;m<12;m++){const idx=y*12+m+1,begin=end,newPaid=idx<=a.prelaunchMonths?0:s.newPaidMonthly[y],lost=begin*s.churn;end=begin+newPaid-lost;const avg=(begin+end)/2,free=avg*a.freeHouseholdsPerPaid,arpu=a.prices.plus*(1-s.aiMix)+a.prices.ai*s.aiMix,gross=avg*arpu,refund=gross*a.refundRate,net=gross-refund,fee=net*a.feeRate,variable=avg*(a.plusUnitCost*(1-s.aiMix)+a.aiUnitCost*s.aiMix)+free*a.freeUnitCost,acquisition=newPaid*s.cac[y],fixed=s.infra[y]+s.support[y]+s.maintenance[y]+s.admin[y],startup=idx===1?a.startupCost:0,contribution=net-fee-variable,operating=contribution-acquisition-fixed-startup;cash+=operating;min=Math.min(min,cash);let row={scenario,year:a.startYear+y,month:m+1,begin,newPaid,lost,end,avg,free,arpu,gross,refund,net,fee,variable,contribution,acquisition,infra:s.infra[y],support:s.support[y],maintenance:s.maintenance[y],admin:s.admin[y],fixed,startup,operating,afterFounder:operating-a.founderEconomicCostMonthly,cash};monthly.push(row);rows.push(row)}
const sum=(k)=>rows.reduce((v,r)=>v+r[k],0); annual.push({scenario,year:a.startYear+y,end,avg:sum("avg")/12,newPaid:sum("newPaid"),gross:sum("gross"),net:sum("net"),fee:sum("fee"),variable:sum("variable"),contribution:sum("contribution"),acquisition:sum("acquisition"),fixed:sum("fixed"),startup:sum("startup"),operating:sum("operating"),afterFounder:sum("afterFounder"),cash,peakFunding:-min,arr:end*rows[0].arpu*12})}}return{monthly,annual}};
const a = JSON.parse(readFileSync(new URL("./assumptions.json", import.meta.url), "utf8"));
const result = project(a);
const tolerance = 1e-7;
if (result.monthly.length !== 36 * Object.keys(a.scenarios).length || result.annual.length !== 3 * Object.keys(a.scenarios).length) throw new Error("Unexpected row count");
const previous = {};
for (const row of result.monthly) {
  for (const v of Object.values(row)) if (typeof v === "number" && !Number.isFinite(v)) throw new Error("Non-finite projection");
  const prior = previous[row.scenario];
  if (row.end < -tolerance || Math.abs(row.end - (row.begin + row.newPaid - row.lost)) > tolerance ||
      Math.abs(row.begin - (prior?.end ?? 0)) > tolerance ||
      Math.abs(row.cash - ((prior?.cash ?? 0) + row.operating)) > tolerance) throw new Error("Reconciliation failed");
  previous[row.scenario] = row;
}
for (const row of result.annual) for (const v of Object.values(row)) if (typeof v === "number" && !Number.isFinite(v)) throw new Error("Non-finite annual projection");
const csv = rows => Object.keys(rows[0]).join(",")+"\n"+rows.map(row=>Object.values(row).map(x=>typeof x==="number"?x.toFixed(2):x).join(",")).join("\n")+"\n";
for (const [name, rows] of Object.entries(result)) writeFileSync(new URL("./"+name+"-projection.csv", import.meta.url), csv(rows));
console.log("Generated", result.monthly.length, "monthly and", result.annual.length, "annual rows.");
