import { readFileSync } from 'node:fs';
import { openStore, transact } from './store.mjs';
const rows=JSON.parse(readFileSync(new URL('./fixtures/handoff-drafts.json',import.meta.url)));
const db=openStore();
const now=new Date().toISOString();
const insert=db.prepare("INSERT OR IGNORE INTO bills VALUES (?,'draft',?,?)");
const total=transact(db,()=>rows.reduce((sum,row)=>{
  const id=[row.jurisdiction,row.numbers,row.year].join('-').toLowerCase().replace(/[^a-z0-9]+/g,'-');
  return sum+insert.run(id,JSON.stringify(row),now).changes;
},0));
console.log(total+' handoff drafts added. Each must be verified and completed before publication.');
