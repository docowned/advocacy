import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
const editor=randomBytes(24).toString('hex');
const viewer=randomBytes(24).toString('hex');
const origin='http://localhost:43873';
const proc=spawn(process.execPath,['server.mjs'],{cwd:process.cwd(),env:{...process.env,PORT:'43873',APP_ORIGIN:origin,LOCAL_HTTP:'1',EDITOR_CODE:editor,MEMBER_CODE:viewer,DB_PATH:':memory:',DEMO_DATA:'1'},stdio:['ignore','pipe','inherit']});
try{
  await once(proc.stdout,'data');
  const api=(path,session,payload,requestOrigin=origin)=>fetch(origin+'/api/'+path,{
    headers:{...(session?{Cookie:session}:{}),...(payload?{'Content-Type':'application/json',Origin:requestOrigin}:{})},
    ...(payload?{method:'POST',body:JSON.stringify(payload)}:{})
  });
  const read=async (...args)=> (await api(...args)).json();
  const login=async code=>{
    const r=await api('login','',{code});
    assert.equal(r.status,200);
    assert.match(r.headers.get('Set-Cookie'),/HttpOnly; SameSite=Strict/);
    return r.headers.get('Set-Cookie').split(';')[0];
  };
  assert.equal((await api('dashboard')).status,200);
  assert.equal((await api('login','',{code:viewer},'https://third.example')).status,403);
  assert.equal((await api('login','',{code:viewer})).status,401);
  const member='', admin=await login(editor);
  assert.equal((await api('editor',member)).status,403);
  assert.equal((await api('editor/bill',member,{})).status,403);
  const start={state:'draft',title:'Test optometry bill',numbers:'HB 99',year:2027,jurisdiction:'mo',type:'bill',category:'scope',status:'active',urgency:'medium'};
  let rec=await read('editor/bill',admin,start);
  assert.ok(rec.id);
  assert.equal((await api('bill/'+rec.id,member)).status,404);
  assert.equal((await api('editor/bill',admin,{...start,id:rec.id,revision:rec.updated,state:'published'})).status,400);
  const published={...start,statusText:'Committee hearing scheduled',summary:'Sample legislation',specialties:['all'],official:'https://house.mo.gov/',source:'https://house.mo.gov/',
    verify:true,state:'published',steps:[{type:'read',text:'Read the bill',url:'https://house.mo.gov/'},{type:'find_legislator',text:'Find your representative'},{type:'other',text:'Check MSMA updates'}]};
  rec=await read('editor/bill',admin,{...published,id:rec.id,revision:rec.updated});
  const visible=await read('dashboard',member);
  assert.equal(visible.bills.length,3);
  assert.ok(visible.bills.some(b=>b.id===rec.id));
  const events=await read('bill/'+rec.id,member);
  assert.equal(events.history.length,1);
  assert.equal((await api('editor/bill',admin,{...published,id:rec.id,revision:'stale'})).status,409);
  assert.equal((await api('editor/bill',admin,{...published,id:rec.id,revision:rec.updated,verify:false,statusText:'Floor action'})).status,400);
  rec=await read('editor/bill',admin,{...published,id:rec.id,revision:rec.updated,verify:false,state:'retired'});
  assert.equal((await read('dashboard',member)).bills.length,2);
  assert.equal((await api('bill/'+rec.id,member)).status,200);
  rec=await read('editor/bill',admin,{...published,id:rec.id,revision:rec.updated,verify:false,state:'hidden'});
  assert.equal((await api('bill/'+rec.id,member)).status,404);
  const shell=await fetch(origin+'/bills/'+rec.id);
  assert.equal(shell.headers.get('cache-control'),'private, no-store');
  assert.equal(shell.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
  await api('logout',admin,{});
  assert.equal((await api('editor',admin)).status,403);
  assert.equal((await api('dashboard')).status,200);
  assert.equal((await fetch(origin+'/advocacy/admin')).status,200);
  assert.equal((await fetch(origin+'/advocacy/api/dashboard')).status,200);
  assert.equal((await fetch(origin+'/advocacy/app.js')).status,200);
  assert.equal((await fetch(origin+'/api/dispatch?__path=api%2Fdashboard')).status,200);
  assert.equal((await fetch(origin+'/advocacy/api/cron')).status,401);
  for(let i=0;i<12;i++)assert.equal((await api('login','',{code:'invalid'})).status,401);
  assert.equal((await api('login','',{code:editor})).status,429);
  console.log('Passed: access, editor roles, CSRF, publication, validation, draft privacy, conflict protection, history, retirement, hide, protected caching, logout.');
}finally{proc.kill();}
