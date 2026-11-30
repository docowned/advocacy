import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const context=new AsyncLocalStorage();
const schema=`CREATE TABLE IF NOT EXISTS bills (id TEXT PRIMARY KEY,state TEXT NOT NULL,content TEXT NOT NULL,updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS history (seq SERIAL PRIMARY KEY,bill TEXT,event TEXT,at TEXT,actor TEXT,content TEXT);
CREATE TABLE IF NOT EXISTS proposals (id SERIAL PRIMARY KEY,bill TEXT,fingerprint TEXT,state TEXT DEFAULT 'pending',content TEXT,UNIQUE(bill,fingerprint));
CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1),content TEXT,updated TEXT);
CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY,role TEXT,expires BIGINT);
CREATE TABLE IF NOT EXISTS check_runs (id SERIAL PRIMARY KEY,at TEXT,content TEXT);
CREATE TABLE IF NOT EXISTS login_attempts (key TEXT PRIMARY KEY,count INTEGER NOT NULL,until_ms BIGINT NOT NULL);`;
export async function openStore(path=process.env.DB_PATH||'data/advocacy.sqlite'){
 if(process.env.DATABASE_URL && process.env.LOCAL_HTTP!=='1'){
  const {Pool}=await import('pg');
  const pool=new Pool({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:10000,idleTimeoutMillis:10000});
  const client=await pool.connect();
  try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(81405219)');await client.query(schema);await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  return {pool,prepare(sql){let i=0;const query=sql.replace(/\?/g,()=>`$${++i}`).replace('INSERT OR IGNORE INTO','INSERT INTO')+(sql.includes('INSERT OR IGNORE')?' ON CONFLICT DO NOTHING':'');const run=async(...args)=>(context.getStore()||pool).query(query,args);return {get:async(...a)=>(await run(...a)).rows[0],all:async(...a)=>(await run(...a)).rows,run:async(...a)=>({changes:(await run(...a)).rowCount})};}};
 }
 if(process.env.LOCAL_HTTP!=='1') throw Error('DATABASE_URL is required in production');
 const {DatabaseSync}=await import('node:sqlite');
 if(path!==':memory:') mkdirSync(dirname(path),{recursive:true,mode:0o700});
 const db=new DatabaseSync(path);db.exec(schema.replaceAll('SERIAL PRIMARY KEY','INTEGER PRIMARY KEY'));return db;
}
export const unpack=row=>({...JSON.parse(row.content),id:row.id,state:row.state,updated:row.updated});
export async function settings(db){const row=await db.prepare('SELECT * FROM settings WHERE id=1').get();return row?{...JSON.parse(row.content),updated:row.updated}:{calendar:{},scope:[]};}
let queue=Promise.resolve();
export async function transact(db,fn){
 if(db.pool){const client=await db.pool.connect();try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(81405220)');const result=await context.run(client,fn);await client.query('COMMIT');return result;}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}}
 const prior=queue;let release;queue=new Promise(r=>release=r);await prior;try{db.exec('BEGIN IMMEDIATE');const result=await fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}finally{release();}
}
