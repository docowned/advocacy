import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { openStore, settings, transact, unpack } from './store.mjs';
import { runCheck } from './checker.mjs';
import { specialties, statuses, categories, urgencies, types, actions, safeLink } from './public/model.js';

const env = process.env;
const local = env.LOCAL_HTTP === '1';
const port = Number(env.PORT || 3000);
const origin = new URL(env.APP_ORIGIN || (local ? 'http://localhost:'+port : 'https://advocacy.docowned.com'));
if ((!local && origin.protocol !== 'https:') || (local && !['localhost','127.0.0.1'].includes(origin.hostname))) throw Error('Invalid application origin');
const editorCode = env.EDITOR_CODE || '';
const validCode = code => code === code.trim() && code.length >= 24 && code.length <= 256;
if (editorCode && !validCode(editorCode)) {
  throw Error('Set a random EDITOR_CODE. Use 24–256 characters.');
}
const parents = (env.EMBED_ORIGINS || '').split(',').map(x=>x.trim()).filter(Boolean).map(x=>{
  const url = new URL(x);
  if (url.protocol !== 'https:' || url.origin !== x) throw Error('Use exact HTTPS embed origins');
  return url.origin;
});
let dbPromise;
const getDB=()=>dbPromise ||= openStore().catch(e=>{dbPromise=undefined;throw e;});
const demo = env.DEMO_DATA === '1' && local;
const demoBills = demo ? JSON.parse(readFileSync(new URL('./fixtures/demo.json',import.meta.url))) : [];
const cookie = local ? 'advocacy-local' : '__Host-advocacy';

const digest = value => createHash('sha256').update(value).digest('hex');
const equal = (a,b) => Boolean(b && timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b))));
const stamp = () => new Date().toISOString();
const staticFiles = Object.fromEntries(['app.js','style.css','model.js'].map(name=>['/'+name,readFileSync(new URL('./public/'+name,import.meta.url))]));
const shell = readFileSync(new URL('./public/index.html',import.meta.url));
function reply(res, status, result) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(result));
}
function fail(message, status=400) { throw Object.assign(Error(message),{status}); }
function text(value,max=3000) { return typeof value === 'string' ? value.trim().slice(0,max) : ''; }
function link(value) { return safeLink(text(value,1000)); }
function webLink(value) { const uri=link(value); return uri.startsWith('https:') ? uri : ''; }
function day(value) {
  const date = text(value,10);
  if (!date) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10)!==date) fail('Enter a valid calendar date.');
  return date;
}
async function member(db,req) {
  const token = String(req.headers.cookie || '').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return {};
  const row=await db.prepare('SELECT role FROM sessions WHERE digest=? AND expires>?').get(digest(token),Date.now());
  return row ? {role:row.role,actor:'Access code: '+row.role,token} : {};
}
async function input(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) fail('Expected JSON.',415);
  if(req.body !== undefined){const raw=Buffer.isBuffer(req.body)?req.body.toString('utf8'):typeof req.body==='string'?req.body:JSON.stringify(req.body);if(Buffer.byteLength(raw)>96000)fail('Request is too large.',413);try{const value=JSON.parse(raw);if(value && typeof value==='object' && !Array.isArray(value))return value;}catch{}fail('Invalid request.');}
  const chunks=[];
  let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    if (size>96_000) fail('Request is too large.',413);
    chunks.push(chunk);
  }
  try {
    const result=JSON.parse(Buffer.concat(chunks).toString());
    if (result && typeof result==='object' && !Array.isArray(result)) return result;
  } catch {}
  fail('Invalid request.');
}
function validate(body, old) {
  const bill={};
  for (const [field,max] of Object.entries({title:90,numbers:180,statusText:280,summary:1200,impact:2400,allies:1200,sponsors:500,committee:250,related:400,externalId:100})) bill[field]=text(body[field],max);
  for (const field of ['official','source','billText','fiscal','committeeUrl','sponsorUrl']) bill[field]=webLink(body[field]);
  for (const field of ['introduced','lastAction','hearing','effective','comment','enactedOn']) bill[field]=day(body[field]);
  for (const [field,values] of Object.entries({jurisdiction:['mo','federal'],type:types,category:Object.keys(categories),status:Object.keys(statuses),urgency:Object.keys(urgencies)})) {
    if (!values.includes(body[field])) fail('Select a valid '+field+'.');
    bill[field]=body[field];
  }
  if ((bill.jurisdiction==='mo' && ['federal_bill','cms_rule'].includes(bill.type)) ||
      (bill.jurisdiction==='federal' && ['bill','joint_resolution','ballot_measure','agency_rule'].includes(bill.type))) fail('Bill type must match the jurisdiction.');
  bill.year=Number(body.year);
  if (!Number.isInteger(bill.year) || bill.year<2000 || bill.year>2100) fail('Enter a valid session year.');
  bill.specialties=Array.isArray(body.specialties)? [...new Set(body.specialties.filter(x=>Object.hasOwn(specialties,x)))]:[];
  bill.steps=Array.isArray(body.steps)?body.steps.slice(0,7).map(step=>{
    if (!step || !Object.hasOwn(actions,step.type)) fail('Select a valid action type.');
    return {type:step.type,text:text(step.text,360),url:link(step.url),deadline:day(step.deadline)};
  }).filter(step=>step.text):[];
  bill.closed=body.closed===true;
  bill.verified=body.verify===true?stamp():old?.verified || '';
  if (!bill.title) fail('Enter a title.');
  if (body.state==='published') {
    if (!bill.summary || !bill.numbers || !bill.statusText || !bill.specialties.length || !bill.source || !bill.official || !bill.verified)
      fail('Publishing requires a bill number, summary, status line, specialty, official link, verification source and verification date.');
    if (bill.steps.length<3 || bill.steps.length>6) fail('Add 3–6 physician action steps.');
    if (bill.steps.some(x=>['read','public_comment','witness_form','join_org'].includes(x.type) && !x.url.startsWith('https:'))) fail('Provide an HTTPS link for each text, comment, witness or organization action.');
    if (bill.jurisdiction==='mo' && ['bill','joint_resolution'].includes(bill.type) &&
        !/(^|\.)(house|senate)\.mo\.gov$/.test(new URL(bill.official).hostname)) fail('Use the official Missouri House or Senate bill link.');
  }
  return bill;
}
const allowedOrigins=new Set([origin.origin,...(env.EXTRA_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean)]);
const csrf = req => allowedOrigins.has(req.headers.origin) && req.headers['sec-fetch-site'] !== 'cross-site';
const published = async db => (await db.prepare("SELECT * FROM bills WHERE state IN ('published','retired') ORDER BY updated DESC").all()).map(unpack);
const history = async (db,id) => (await db.prepare('SELECT event, at, content FROM history WHERE bill=? ORDER BY seq DESC').all(id))
  .map(row=>({event:row.event,at:row.at,...JSON.parse(row.content)}));
const proposals = async db => (await db.prepare("SELECT * FROM proposals WHERE state='pending' ORDER BY id DESC").all())
  .map(row=>({id:row.id,bill:row.bill,...JSON.parse(row.content)}));

export async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  if (!local) res.setHeader('Strict-Transport-Security','max-age=31536000');
  res.setHeader('Content-Security-Policy',`default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' ${parents.join(' ')}`);
  try {
    const url=new URL(req.url,origin);
    const rawPath=url.pathname==='/api/dispatch'?('/'+(url.searchParams.get('__path')||'')):url.pathname;
    const path=rawPath.replace(/^\/advocacy(?=\/|$)/,'')||'/';
    if (req.method==='GET' && Object.hasOwn(staticFiles,path)) {
      res.writeHead(200,{'Content-Type':path.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'});
      return res.end(staticFiles[path]);
    }
    if (req.method==='GET' && (['/','/admin','/about','/lookup'].includes(path) || /^\/bills\/[a-z0-9-]+$/.test(path))) {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      return res.end(shell);
    }
    const db=await getDB();
    if(req.method==='GET' && path==='/api/cron'){
      if(!env.CRON_SECRET || !equal(String(req.headers.authorization||''),'Bearer '+env.CRON_SECRET))fail('Unauthorized.',401);
      const result=await runCheck(db);return reply(res,result.errors?502:200,result);
    }
    const who=await member(db,req);
    if (req.method==='GET' && path==='/api/session') return reply(res,200,{role:who.role || null});
    if (req.method==='POST' && !csrf(req)) fail('Invalid request origin.',403);
    if (req.method==='POST' && path==='/api/login') {
      const now=Date.now();
      const ip=digest(String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0]);
      const {code}=await input(req);
      const access=text(code,256);
      const role=equal(access,editorCode)?'editor':'';
      const permitted=await transact(db,async()=>{
        const attempt=await db.prepare('SELECT * FROM login_attempts WHERE key=?').get(ip);
        if(attempt && Number(attempt.until_ms)>now && attempt.count>=12)return false;
        if(!role){const count=attempt&&Number(attempt.until_ms)>now?attempt.count+1:1;const until=attempt&&Number(attempt.until_ms)>now?Number(attempt.until_ms):now+900000;
          await db.prepare('INSERT INTO login_attempts VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET count=excluded.count,until_ms=excluded.until_ms').run(ip,count,until);
        }else await db.prepare('DELETE FROM login_attempts WHERE key=?').run(ip);
        return true;
      });
      if(!permitted)fail('Too many attempts. Try again in 15 minutes.',429);
      if(!role)fail('Access code was not accepted.',401);
      await db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
      const token=randomBytes(32).toString('hex');
      await db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(token),role,now+28800000);
      res.setHeader('Set-Cookie',cookie+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800'+(local?'':'; Secure'));
      return reply(res,200,{role});
    }
    if (req.method==='POST' && path==='/api/logout') {
      if (who.token) await db.prepare('DELETE FROM sessions WHERE digest=?').run(digest(who.token));
      res.setHeader('Set-Cookie',cookie+'=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'+(local?'':'; Secure'));
      return reply(res,200,{});
    }
    if (req.method==='GET' && path==='/api/dashboard') {
      const bills=await published(db);
      const cfg=await settings(db);
      return reply(res,200,{bills:[...bills.filter(x=>x.state==='published'),...demoBills],settings:cfg,demo,parents,
        updated:[cfg.updated,...bills.map(x=>x.updated), (await db.prepare("SELECT MAX(at) AS at FROM history WHERE event IN ('Publication: published','Publication: retired','Publication: hidden')").get()).at].filter(Boolean).sort().at(-1) || null,role:who.role});
    }
    const billPath=path.match(/^\/api\/bill\/([a-z0-9-]{1,110})$/);
    if (req.method==='GET' && billPath) {
      const row=await db.prepare('SELECT * FROM bills WHERE id=?').get(billPath[1]);
      const bill=row && (['published','retired'].includes(row.state) || who.role==='editor') ? unpack(row) : demoBills.find(x=>x.id===billPath[1]);
      if (!bill) fail('Bill unavailable.',404);
      const events=(await history(db,bill.id)).filter(event=>who.role==='editor'||event.state==='published'||event.state==='retired');
      return reply(res,200,{bill,history:events});
    }
    if (who.role!=='editor') fail('Editor access required.',403);
    if (req.method==='GET' && path==='/api/editor') return reply(res,200,{
      bills:(await db.prepare('SELECT * FROM bills ORDER BY updated DESC').all()).map(unpack),settings:await settings(db),proposals:await proposals(db),
      lastRun:await db.prepare('SELECT * FROM check_runs ORDER BY id DESC LIMIT 1').get()
    });
    if (req.method==='POST' && path==='/api/editor/settings') {
      const body=await input(req);
      const calendar=Object.fromEntries(['prefile','start','passage','adjournment'].map(key=>[key,day(body.calendar?.[key])]));
      const dates=Object.values(calendar);
      if (dates.some(Boolean) && (!dates.every(Boolean) || dates.some((x,i)=>i>0 && x<=dates[i-1]))) fail('Enter all four calendar dates in chronological order.');
      const scope=Array.isArray(body.scope)?body.scope.slice(0,9).map(row=>({
        profession:text(row.profession,80),seeking:text(row.seeking,500),mo:text(row.mo,500),federal:text(row.federal,500),
        threat:['high','medium','low'].includes(row.threat)?row.threat:'low',bills:text(row.bills,500)
      })).filter(row=>row.profession):[];
      const config={calendar,scope,weekly:text(body.weekly,360),weeklyUrl:webLink(body.weeklyUrl),guide:webLink(body.guide),guideLabel:text(body.guideLabel,100)};
      await db.prepare('INSERT INTO settings VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content,updated=excluded.updated').run(JSON.stringify(config),stamp());
      return reply(res,200,{});
    }
    if (req.method==='POST' && path==='/api/editor/bill') {
      const body=await input(req);
      if (!['draft','published','retired','hidden'].includes(body.state)) fail('Invalid publication state.');
      const result=await transact(db,async()=>{
        const old=body.id && await db.prepare('SELECT * FROM bills WHERE id=?').get(body.id);
        if (body.id && !old) fail('Bill unavailable.',404);
        if (old && old.updated!==body.revision) fail('This bill changed. Reopen it before saving.',409);
        const oldBill=old && unpack(old);
        if (body.state==='hidden' && !old) fail('Save the record before hiding it.');
        if (body.state==='retired' && old?.state!=='published' && old?.state!=='retired') fail('Publish a bill before retiring it.');
        if (body.state==='draft' && old && old.state!=='draft') fail('Use Retire to take a published bill off the dashboard.');
        const bill=validate(body,oldBill);
        const verificationChanged=!oldBill || ['status','statusText','lastAction','hearing','comment','source','official'].some(key=>(oldBill[key]||'')!==(bill[key]||''));
        if (body.state==='published' && (verificationChanged || old?.state!=='published') && !body.verify)
          fail('Confirm today’s verification before publishing a changed status, hearing, deadline or source.');
        const id=old?.id || [bill.jurisdiction,bill.numbers || bill.title,bill.year].join('-').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,110);
        if (!old && await db.prepare('SELECT 1 FROM bills WHERE id=?').get(id)) fail('A record with that bill number and year already exists.',409);
        const updated=stamp();
        await db.prepare('INSERT INTO bills VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state,content=excluded.content,updated=excluded.updated')
          .run(id,body.state,JSON.stringify(bill),updated);
        const statusChanged=!old || ['status','statusText','urgency'].some(key=>oldBill[key]!==bill[key]);
        const event=body.state!==old?.state?'Publication: '+body.state:statusChanged?'Status updated':'Bill edited';
        await db.prepare('INSERT INTO history(bill,event,at,actor,content) VALUES (?,?,?,?,?)')
          .run(id,event,updated,who.actor,JSON.stringify({state:body.state,status:bill.status, statusText:bill.statusText,source:bill.source}));
        if (body.proposal && body.state==='published') {
          const changed=await db.prepare("UPDATE proposals SET state='accepted' WHERE id=? AND bill=? AND state='pending'").run(body.proposal,id);
          if (!changed.changes) fail('That checker proposal has already been reviewed.',409);
        }
        return {id,updated};
      });
      return reply(res,200,result);
    }
    if (req.method==='POST' && path==='/api/editor/dismiss') {
      const body=await input(req);
      await db.prepare("UPDATE proposals SET state='rejected' WHERE id=? AND state='pending'").run(Number(body.id));
      return reply(res,200,{});
    }
    fail('Not found.',404);
  } catch (error) {
    if (!error.status) console.error('Advocacy request failed',error.code || error.name);
    if (!res.headersSent) reply(res,error.status || 500,{error:error.status?error.message:'Something went wrong.'});
  }
}
if(process.argv[1] && import.meta.url===new URL('file:'+process.argv[1]).href)createServer(handler).listen(port,'127.0.0.1',()=>console.log('Advocacy listening on port '+port));
