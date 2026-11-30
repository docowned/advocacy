import { createHash } from 'node:crypto';
import { openStore, settings, unpack, transact } from './store.mjs';
import { centralDay, session, active } from './public/model.js';

export async function runCheck(db){
const now=new Date();
const today=centralDay(now);
const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Chicago',hour:'2-digit',hourCycle:'h23'}).format(now));
const weekday=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short'}).format(now);
 

const tracked=(await db.prepare("SELECT * FROM bills WHERE state='published'").all()).map(unpack)
  .filter(b=>b.jurisdiction==='mo'&&active(b)&&b.externalId);
const counts={checked:0,proposals:0,errors:0,issues:[]};
if (tracked.length&&!process.env.OPENSTATES_API_KEY){
  counts.errors=tracked.length;
  counts.issues.push('OPENSTATES_API_KEY is missing.');
} else for(let offset=0;offset<tracked.length;offset+=8){
 await Promise.all(tracked.slice(offset,offset+8).map(async bill=>{
  try{
    const id=bill.externalId.match(/^ocd-bill\/([0-9a-f-]{36})$/i)?.[1];
    if(!id) throw Error('Invalid Open States identifier');
    const response=await fetch('https://v3.openstates.org/bills/ocd-bill/'+id+'?include=actions',{
      headers:{'X-API-KEY':process.env.OPENSTATES_API_KEY},signal:AbortSignal.timeout(15000),redirect:'error'
    });
    if(!response.ok) throw Error('Upstream status '+response.status);
    const item=await response.json();
    const date=String(item.latest_action_date||'').slice(0,10);
    const action=String(item.latest_action_description||'').trim().slice(0,280);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!action) throw Error('Latest action is missing');
    counts.checked++;
    if((bill.lastAction===date&&bill.statusText===action)||(bill.lastAction&&bill.lastAction>date)) return;
    const suggestedStatus=/signed by (the )?governor|approved by (the )?governor/i.test(action)?'enacted':
      /third read and passed|third reading and passed/i.test(action)?'passed-chamber':null;
    const fingerprint=createHash('sha256').update(JSON.stringify({date,action})).digest('hex');
    const change={date,action,suggestedStatus,source:bill.official};
    const inserted=await transact(db,async()=>{
      const current=await db.prepare('SELECT state,updated FROM bills WHERE id=?').get(bill.id);
      if(current?.state!=='published'||current.updated!==bill.updated) return 0;
      return (await db.prepare('INSERT OR IGNORE INTO proposals(bill,fingerprint,content) VALUES (?,?,?)')
        .run(bill.id,fingerprint,JSON.stringify(change))).changes;
    });
    counts.proposals+=inserted;
  }catch(error){
    counts.errors++;
    counts.issues.push(bill.id+': '+error.message);
  }
 }));
}
counts.summary=`${counts.checked} Missouri records checked · ${counts.proposals} new proposals · ${counts.errors} errors`;
await db.prepare('INSERT INTO check_runs(at,content) VALUES (?,?)').run(now.toISOString(),JSON.stringify(counts));
console.log(counts.summary);
return counts;
}
if(process.argv[1] && import.meta.url===new URL('file:'+process.argv[1]).href){const db=await openStore();try{const result=await runCheck(db);if(result.errors)process.exitCode=1;}finally{if(db.pool)await db.pool.end();else db.close();}}
