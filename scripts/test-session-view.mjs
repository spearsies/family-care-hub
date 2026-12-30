import assert from 'node:assert/strict';
import { sessionMarker, watchSessionView, SESSION_INVALIDATED } from '../app/session-state.ts';
import { getHouseholds } from '../app/care-client.ts';
assert.equal(sessionMarker('x=1; __Host-fch-session-state=one; y=2'), 'one');
assert.equal(sessionMarker('__Host-fch-auth=private'), '');
for (const trigger of ['timer','focus','visibilitychange','pageshow']) {
  const target=new EventTarget(), visibility=new EventTarget();
  let value='first', invalidations=0, tick, stopped=false;
  const stop=watchSessionView(target,visibility,()=>value,()=>invalidations++,check=>{tick=check;return()=>{stopped=true;};});
  tick(); assert.equal(invalidations,0);
  value='second';
  if(trigger==='timer') tick(); else (trigger==='visibilitychange'?visibility:target).dispatchEvent(new Event(trigger));
  assert.equal(invalidations,1,trigger+' clears an old identity');
  tick(); target.dispatchEvent(new Event(SESSION_INVALIDATED)); assert.equal(invalidations,1);
  stop(); assert.ok(stopped);
}
for(const trigger of ['pagehide',SESSION_INVALIDATED]) {
 const target=new EventTarget(); let cleared=0;
 const stop=watchSessionView(target,new EventTarget(),()=>'',()=>cleared++,()=>()=>{});
 target.dispatchEvent(new Event(trigger)); assert.equal(cleared,1); stop();
}
{
 const target=new EventTarget(); let cleared=0;
 const stop=watchSessionView(target,new EventTarget(),()=>'',()=>cleared++,()=>()=>{});
 const event=new Event('pageshow');Object.defineProperty(event,'persisted',{value:true});
 target.dispatchEvent(event);assert.equal(cleared,1,'bfcache cannot restore old household data');stop();
}
// Real shared API client: a denied member/entry response or a late result after
// an identity change must never be returned to the workspace component.
const originalFetch=globalThis.fetch;
globalThis.window=new EventTarget();
globalThis.document={cookie:'__Host-fch-session-state=first'};
let invalidations=0;window.addEventListener(SESSION_INVALIDATED,()=>invalidations++);
try {
 for(const status of [401,403,404]) {
  globalThis.fetch=async()=>Response.json({error:'Denied'},{status});
  await assert.rejects(getHouseholds());
 }
 assert.equal(invalidations,3);
 globalThis.fetch=async()=>{document.cookie='__Host-fch-session-state=second';return Response.json({households:[{id:'old-household'}]});};
 await assert.rejects(getHouseholds());assert.equal(invalidations,4,'late identity response discarded');
 globalThis.fetch=async()=>Response.json({households:[{id:'current-household'}]});
 assert.deepEqual(await getHouseholds(),[{id:'current-household'}]);
 globalThis.fetch=async()=>Response.json({error:'Conflict'},{status:409});
 await assert.rejects(getHouseholds());assert.equal(invalidations,4,'ordinary conflicts do not invalidate session');
} finally {globalThis.fetch=originalFetch;delete globalThis.window;delete globalThis.document;}
console.log('Session marker, tab lifecycle, denied access and in-flight identity-change tests passed.');
