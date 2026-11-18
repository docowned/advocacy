import {specialties,categories,statuses,urgencies,types,actions,tabs,active,session,centralDay,safeLink,resources,professions} from './model.js';
const el=document.querySelector('#app');
const params=new URLSearchParams(location.search);
const embedded=params.get('embed')==='1';
if(embedded) document.body.classList.add('embedded');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const set=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
const pretty=value=>value?new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:value.length===10?'UTC':'America/Chicago'}).format(new Date(value)):'—';
const options=(choices,value)=>Object.entries(choices).map(([key,label])=>`<option value="${esc(key)}" ${key===value?'selected':''}>${esc(label)}</option>`).join('');
const link=(label,url,cls='')=>safeLink(url)?`<a class="${cls}" href="${esc(safeLink(url))}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`:'';
const record=id=>'/bills/'+encodeURIComponent(id)+(embedded?'?embed=1':'');
const route=path=>path+(embedded?'?embed=1':'');
const pills=(label,key='')=>`<span class="pill ${esc(key)}">${esc(label)}</span>`;
const message=error=>error?.message || 'Please try again.';
async function api(path,payload){
  const response=await fetch('/api/'+path,payload===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data=await response.json();
  if(!response.ok) throw Error(data.error);
  return data;
}
function frame(content,role=''){
  el.innerHTML=`<header class="top"><div class="shell"><a class="wordmark" href="/">MSMA<span>Member Advocacy</span></a><nav class="row">${role==='editor'?'<a href="/admin">Editor workspace</a>':''}${role?'<button class="link" id="signout">Sign out</button>':''}</nav></div></header>${content}
  <footer class="footer"><div class="shell row"><span>Powered by DocOwned</span><a class="standalone" href="/about">About and sources</a></div></footer>`;
  document.querySelector('#signout')?.addEventListener('click',async()=>{await api('logout',{});location.reload();});
}
function showAccessForm(){
  frame(`<main id="main" class="panel login"><span class="badge">Members only</span><h1>Missouri Physician Advocacy</h1><p>Enter the access code provided by DocOwned to view legislative updates and physician actions.</p>
  <form id="login"><label>DocOwned access code<input name="code" type="password" autocomplete="current-password" required maxlength="256"></label><button class="primary">Open dashboard</button><div class="error" role="alert"></div></form></main>`);
  document.querySelector('#login')?.addEventListener('submit',async event=>{
    event.preventDefault();
    try{await api('login',{code:new FormData(event.target).get('code')});location.reload();}
    catch(error){event.target.querySelector('.error').textContent=message(error);}
  });
}
const lookupLinks=()=>`<ul><li>${link('Find your Missouri state legislators','https://www.senate.mo.gov/05info/leg_lookup.htm')}</li><li>${link('Find your U.S. representative','https://www.house.gov/representatives/find-your-representative')}</li><li>${link('Find Missouri’s U.S. senators','https://www.senate.gov/states/MO/intro.htm')}</li></ul>`;
function lookup(role){
  frame(`<main id="main" class="shell content"><section class="panel"><h1>Find my legislators</h1><p>Use the official directories to look up your districts and contact details.</p>${lookupLinks()}<a href="${route('/')}">Back to dashboard</a></section></main>`,role);
}
function about(role){
  frame(`<main id="main" class="shell content"><article class="panel"><h1>About the dashboard</h1><p>MSMA editors select Missouri and federal items affecting care in Missouri, verify status against official records, and publish member guidance.</p><p>Use each card’s verification source and official record to confirm hearing times and deadlines before acting. This service provides legislative information and does not provide legal advice.</p><a href="/">Back to dashboard</a></article></main>`,role);
}
const resourceSections=()=>Object.entries(Object.groupBy(resources,entry=>entry[0])).map(([group,items])=>`<article class="panel"><h3>${esc(group)}</h3><ul>${items.map(([,name,role,url])=>`<li>${link(name,url)} <span class="small">${esc(role)}</span></li>`).join('')}</ul></article>`).join('');
function scopeTable(rows){
  if(!rows.length) return '<p class="small">Scope tracker updates will appear here once published.</p>';
  return `<table class="scope"><thead><tr><th>Profession</th><th>What they are seeking</th><th>Missouri</th><th>Federal</th><th>Threat level</th></tr></thead><tbody>${[...rows].sort((a,b)=>Object.keys(urgencies).indexOf(a.threat)-Object.keys(urgencies).indexOf(b.threat)).map(row=>`<tr><td><strong>${esc(row.profession)}</strong></td><td data-label="Seeking">${esc(row.seeking||'—')}</td><td data-label="Missouri">${esc(row.mo||'—')} ${row.bills?.split(',').map(id=>id.trim()).filter(Boolean).map(id=>`<a href="${record(id)}">${esc(id.toUpperCase())}</a>`).join(' ')||''}</td><td data-label="Federal">${esc(row.federal||'—')}</td><td data-label="Threat level">${pills(row.threat,row.threat)}</td></tr>`).join('')}</tbody></table>`;
}
function billDetails(bill,cfg){
  const dates={Introduced:bill.introduced,'Last action':bill.lastAction,Hearing:bill.hearing,Effective:bill.effective,'Comments close':bill.comment};
  const sources=[['Official record',bill.official],['Verification source',bill.source],['Bill text',bill.billText],['Fiscal note',bill.fiscal]].map(([name,url])=>link(name,url,'button')).join('');
  return `<section><h4>Bill summary</h4><p>${esc(bill.summary)}</p></section>
  ${bill.impact?`<section><h4>Why it matters to Missouri physicians</h4><p>${esc(bill.impact)}</p></section>`:''}
  <section><h4>Actions a physician can take</h4><ol>${bill.steps.map(step=>`<li>${esc(step.text)} ${step.type==='find_legislator'&&!step.url?`<a href="${route('/lookup')}">${actions[step.type]}</a>`:link(actions[step.type],step.url)} ${step.deadline?`<strong>Due ${pretty(step.deadline)}</strong>`:''}</li>`).join('')}</ol>${link(cfg.guideLabel||'Tyler’s advocacy guidance',cfg.guide)}</section>
  <section><h4>Who are MSMA’s allies</h4><p>${esc(bill.allies||'MSMA has not listed allies for this item.')}</p></section>
  ${Object.values(dates).some(Boolean)?`<section><h4>Key dates</h4><ul>${Object.entries(dates).filter(([,date])=>date).map(([name,date])=>`<li>${name} · ${pretty(date)}</li>`).join('')}</ul></section>`:''}
  ${bill.sponsors||bill.committee?`<section><h4>Sponsors and committee</h4><p>${link(bill.sponsors,bill.sponsorUrl)||esc(bill.sponsors)}</p><p>${link(bill.committee,bill.committeeUrl)||esc(bill.committee)}</p></section>`:''}
  ${bill.related?`<section><h4>Related bills</h4><div class="row">${bill.related.split(',').map(id=>id.trim()).filter(Boolean).map(id=>`<a href="${record(id)}">${esc(id)}</a>`).join('')}</div></section>`:''}
  <section><h4>Sources and status history</h4><div class="row">${sources}</div><div data-history aria-live="polite"></div></section>`;
}
function card(bill,cfg,stars,opened=false){
  const name=bill.jurisdiction==='mo'?'Missouri':'Federal';
  const cutoff=Date.now()-session(cfg.calendar).staleDays*86400000;
  const stale=active(bill)&&!bill.demo&&(!bill.verified||Date.parse(bill.verified)<cutoff);
  return `<details class="card" data-bill="${esc(bill.id)}" ${opened?'open':''}><summary>
  <div class="tags">${pills(name)} ${pills(categories[bill.category])} ${pills(statuses[bill.status],bill.status)} ${pills(urgencies[bill.urgency],bill.urgency)} ${bill.demo?pills('Illustrative sample'):''} ${bill.state==='retired'?pills('No longer tracked'):''}</div>
  <div class="small">${esc(bill.numbers)} · ${esc(bill.year)}</div><h3>${esc(bill.title)}</h3><p>${esc(bill.statusText)}</p>
  <div class="small">${bill.demo?'Sample only':bill.verified?'Verified '+pretty(bill.verified):'Verification pending'} ${stale?' · Needs verification':''} · ${bill.specialties.map(key=>esc(specialties[key])).join(', ')}</div></summary>
  <div class="detail">${billDetails(bill,cfg)}<div class="row"><button data-star aria-pressed="${stars.has(bill.id)}">${stars.has(bill.id)?'Remove from watch list':'Add to watch list'}</button><button data-share>Share</button><a href="mailto:?subject=${encodeURIComponent(bill.title)}&amp;body=${encodeURIComponent(new URL(record(bill.id),location.origin).href)}">Email link</a><span class="small" data-shared role="status"></span></div></div></details>`;
}
async function dashboard(role){
  const data=await api('dashboard');
  const cfg=data.settings;
  const stars=new Set(get('advocacy-watch',[]));
  const chosen=location.pathname.match(/^\/bills\/([a-z0-9-]+)$/)?.[1] || params.get('bill');
  let target;
  if(chosen){try{target=(await api('bill/'+encodeURIComponent(chosen))).bill;}catch{}}
  const filters={tab:params.get('tab')||'all',specialty:params.get('specialty')||get('advocacy-specialty','all'),category:params.get('category')||'',status:params.get('status')||'',urgency:params.get('urgency')||'',q:params.get('q')||'',sort:params.get('sort')||'priority',metric:params.get('metric')||''};
  for(const [key,values] of Object.entries({tab:tabs,specialty:specialties,category:categories,status:statuses,urgency:urgencies,sort:{priority:1,recent:1,number:1}})) if(filters[key]&&!Object.hasOwn(values,filters[key])) filters[key]=key==='tab'||key==='specialty'?'all':key==='sort'?'priority':'';
  const today=centralDay();
  const sixMonths=new Date(today+'T12:00:00Z');
  const month=sixMonths.getUTCMonth()-6;
  const originalDay=sixMonths.getUTCDate();
  sixMonths.setUTCDate(1);
  sixMonths.setUTCMonth(month);
  sixMonths.setUTCDate(Math.min(originalDay,new Date(Date.UTC(sixMonths.getUTCFullYear(),sixMonths.getUTCMonth()+1,0)).getUTCDate()));
  const metrics={
    mo:['Active Missouri items',b=>b.jurisdiction==='mo'&&active(b)],
    scope:['Active scope-of-practice items',b=>b.category==='scope'&&active(b)],
    enacted:['Enacted in the last 6 months',b=>b.status==='enacted'&&b.enactedOn&&b.enactedOn<=today&&b.enactedOn>=sixMonths.toISOString().slice(0,10)],
    comment:['Federal items open for comment',b=>b.jurisdiction==='federal'&&active(b)&&b.comment&&b.comment>=today]
  };
  if(!Object.hasOwn(metrics,filters.metric)) filters.metric='';
  frame(`<section class="hero"><div class="shell hero-inner"><div><span class="badge">${esc(session(cfg.calendar).label)}</span><h1>Missouri Physician Advocacy</h1><p>Track Missouri legislation and federal policy that affects your practice.</p><p class="small">Last updated · ${data.updated?pretty(data.updated):'Awaiting publication'}</p></div><a class="button primary" href="${route('/lookup')}">Find my legislators</a></div></section>
  <main id="main" class="shell content">
  ${data.demo?'<aside class="notice"><strong>Demo workspace</strong>Sample records are illustrative and may not reflect current legislation.</aside>':''}
  ${cfg.weekly?`<aside class="notice"><strong>This week</strong>${esc(cfg.weekly)} ${link('Read the update',cfg.weeklyUrl)}</aside>`:''}
  <div class="stats">${Object.entries(metrics).map(([key,[label,test]])=>`<button data-metric="${key}"><strong>${data.bills.filter(test).length}</strong><span>${esc(label)}</span></button>`).join('')}</div>
  <div class="filters"><div class="controls">
  <label>Search legislation<input data-filter="q" type="search" placeholder="Bill number or keyword" value="${esc(filters.q)}"></label>
  ${[['specialty','Specialty',specialties],['category','Category',{'':'All categories',...categories}],['status','Status',{'':'All statuses',...statuses}],['urgency','Urgency',{'':'All priorities',...urgencies}],['sort','Sort',{priority:'Priority',recent:'Recently updated',number:'Bill number'}]].map(([key,label,choices])=>`<label>${label}<select data-filter="${key}">${options(choices,filters[key])}</select></label>`).join('')}
  </div></div><nav class="tabs" aria-label="Legislation views">${Object.entries(tabs).map(([key,label])=>`<button data-tab="${key}">${label}</button>`).join('')}<button class="link" data-clear>Clear filters</button></nav>
  <p class="small count" aria-live="polite"></p><div class="cards" id="bills"></div>
  <h2 class="section-title">Scope-of-practice tracker</h2><div class="panel">${scopeTable(cfg.scope)}</div>
  <h2 class="section-title">Advocacy resources</h2>${cfg.guide?`<p>${link(cfg.guideLabel||'Tyler’s advocacy guidance',cfg.guide)}</p>`:''}<div class="resources">${resourceSections()}</div></main>`,role);
  const list=document.querySelector('#bills');
  const compact=value=>String(value).toLowerCase().replace(/[^a-z0-9]/g,'');
  const update=()=>{
    const url=new URL(location.href);
    for(const [key,value] of Object.entries(filters)){
      if(value&&value!=='all'&&value!=='priority') url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    history.replaceState(null,'',url);
  };
  const render=(showTarget=false)=>{
    const opened=new Set([...list.querySelectorAll('details[open]')].map(node=>node.dataset.bill));
    if(showTarget&&target) opened.add(target.id);
    let bills=data.bills.filter(b=>{
      const tab=filters.tab;
      if(tab!=='all' && !(tab==='scope'?b.category==='scope':tab==='enacted'?b.status==='enacted':tab==='watch'?stars.has(b.id):b.jurisdiction===tab)) return false;
      if(filters.metric&&!metrics[filters.metric][1](b)) return false;
      if(filters.specialty!=='all'&&!b.specialties.includes('all')&&!b.specialties.includes(filters.specialty)) return false;
      if(['category','status','urgency'].some(key=>filters[key]&&b[key]!==filters[key])) return false;
      const q=filters.q.trim().toLowerCase();
      return !q||[b.numbers,b.title,b.summary,b.impact,b.allies,b.sponsors].join(' ').toLowerCase().includes(q)||(compact(q)&&compact(b.numbers).includes(compact(q)));
    });
    const recent=(a,b)=>(b.lastAction||b.updated||'').localeCompare(a.lastAction||a.updated||'');
    const rank=(choices,key)=>Object.keys(choices).indexOf(key);
    bills.sort((a,b)=>filters.sort==='number'?a.numbers.localeCompare(b.numbers,undefined,{numeric:true}):filters.sort==='recent'?(b.updated||'').localeCompare(a.updated||''):rank(urgencies,a.urgency)-rank(urgencies,b.urgency)||rank(statuses,a.status)-rank(statuses,b.status)||recent(a,b));
    if(showTarget&&target) bills=[target,...bills.filter(b=>b.id!==target.id)];
    document.querySelector('.count').textContent=bills.length+' '+(bills.length===1?'item':'items')+(filters.metric?' · '+metrics[filters.metric][0]:'');
    list.innerHTML=bills.length?bills.map(b=>card(b,cfg,stars,opened.has(b.id))).join(''):`<div class="panel"><strong>${showTarget&&chosen?'Bill unavailable':data.bills.length?'No bills match these filters':'No bills have been published'}</strong><p><button data-clear>Clear filters</button></p></div>`;
    for(const button of document.querySelectorAll('[data-tab]')) button.setAttribute('aria-pressed',button.dataset.tab===filters.tab);
    for(const button of document.querySelectorAll('[data-metric]')) button.setAttribute('aria-pressed',button.dataset.metric===filters.metric);
    if(showTarget&&target) requestAnimationFrame(()=>[...list.children].find(node=>node.dataset.bill===target.id)?.scrollIntoView({block:'start'}));
  };
  document.querySelector('.filters').addEventListener('input',event=>{
    const key=event.target.dataset.filter;
    if(!key) return;
    filters[key]=event.target.value;
    if(key==='specialty') set('advocacy-specialty',filters.specialty);
    update();render();
  });
  document.querySelector('#main').addEventListener('click',async event=>{
    const button=event.target.closest('button');
    if(!button) return;
    if(button.hasAttribute('data-clear')){
      Object.assign(filters,{tab:'all',specialty:'all',category:'',status:'',urgency:'',q:'',sort:'priority',metric:''});
      set('advocacy-specialty','all');
      document.querySelectorAll('[data-filter]').forEach(node=>node.value=filters[node.dataset.filter]);
    }else if(button.dataset.tab){filters.tab=button.dataset.tab;filters.metric='';}
    else if(button.dataset.metric){filters.metric=filters.metric===button.dataset.metric?'':button.dataset.metric;filters.tab='all';}
    else{
      const node=button.closest('[data-bill]');
      if(!node) return;
      const id=node.dataset.bill;
      if(button.hasAttribute('data-star')){
        stars.has(id)?stars.delete(id):stars.add(id);set('advocacy-watch',[...stars]);
        if(filters.tab==='watch') render();
        else{button.setAttribute('aria-pressed',stars.has(id));button.textContent=stars.has(id)?'Remove from watch list':'Add to watch list';}
      }
      if(button.hasAttribute('data-share')){
        const url=new URL(record(id).split('?')[0],location.origin).href;
        try{if(navigator.share) await navigator.share({url});else{await navigator.clipboard.writeText(url);node.querySelector('[data-shared]').textContent='Link copied';}}
        catch(error){if(error.name!=='AbortError') node.querySelector('[data-shared]').textContent=url;}
      }
      return;
    }
    update();render();
  });
  list.addEventListener('toggle',async event=>{
    const node=event.target;
    if(!node.open||!node.dataset.bill) return;
    const box=node.querySelector('[data-history]');
    if(!box||box.dataset.loaded) return;
    try{
      const {history:events}=await api('bill/'+encodeURIComponent(node.dataset.bill));
      box.innerHTML=events.length?`<ul>${events.map(item=>`<li>${pretty(item.at)} · ${esc(item.event)} · ${esc(item.statusText)} ${link('Source',item.source)}</li>`).join('')}</ul>`:'<p class="small">No status history recorded.</p>';
      box.dataset.loaded='1';
    }catch(error){box.textContent=message(error);}
  },true);
  render(true);
  if(embedded&&window.parent!==window){
    const observer=new ResizeObserver(()=>data.parents.forEach(targetOrigin=>window.parent.postMessage({type:'docowned-dashboard-height',height:document.body.scrollHeight},targetOrigin)));
    observer.observe(document.body);
  }
}
const field=(label,key,value='',type='text',max=500)=>`<label>${label}<input name="${key}" type="${type}" maxlength="${max}" value="${esc(value)}"></label>`;
const area=(label,key,value='',max=1200)=>`<label>${label}<textarea name="${key}" maxlength="${max}">${esc(value)}</textarea></label>`;
const select=(label,key,choices,value)=>`<label>${label}<select name="${key}">${options(choices,value)}</select></label>`;
const checkbox=(label,key,checked)=>`<label><input type="checkbox" name="${key}" ${checked?'checked':''}> ${label}</label>`;
const mapLabels=items=>Object.fromEntries(items.map(key=>[key,key.replaceAll('_',' ')]));
const humanDate=key=>({prefile:'Pre-filing opens',start:'Session opens',passage:'Last day for passage',adjournment:'Adjournment',introduced:'Introduced',lastAction:'Last action',hearing:'Next hearing',effective:'Effective',comment:'Comment deadline',enactedOn:'Enacted'}[key]);
async function admin(){
  const data=await api('editor');
  const cfg=data.settings;
  const staleDate=Date.now()-session(cfg.calendar).staleDays*86400000;
  const stale=data.bills.filter(b=>b.state==='published'&&active(b)&&(!b.verified||Date.parse(b.verified)<staleDate));
  frame(`<main id="main" class="shell content"><h1>Editor workspace</h1><p><a href="/">Member dashboard</a></p>
  <div class="editor-layout"><div class="editor-list">
  <section class="panel"><h2>Check status</h2><p class="small">${data.lastRun?'Last check · '+pretty(data.lastRun.at):'No checker run recorded'}</p>
  ${data.lastRun?`<p>${esc(JSON.parse(data.lastRun.content).summary)}</p>`:''}
  <h3>Needs verification</h3>${stale.length?stale.map(b=>`<button data-edit="${esc(b.id)}">${esc(b.numbers)} · ${esc(b.title)}</button>`).join(' '):'<p class="small">No published items are overdue.</p>'}
  <h3>Checker review</h3>${data.proposals.length?data.proposals.map(p=>`<article><p><strong>${esc(p.bill)}</strong><br>${esc(p.action||'')} ${p.hearing?' · Hearing '+pretty(p.hearing):''}<br>${link('Check official record',p.source)}</p><div class="row"><button data-proposal="${p.id}">Review</button><button data-dismiss="${p.id}">Dismiss</button></div></article>`).join(''):'<p class="small">No pending changes.</p>'}</section>
  <section class="panel editor-list"><h2>Bills</h2><button class="primary" data-edit="">Add bill</button>${data.bills.map(b=>`<button data-edit="${esc(b.id)}">${esc(b.numbers||b.id)} · ${esc(b.title)} (${esc(b.state)})</button>`).join('')}</section></div>
  <section class="panel" id="editor"></section></div>
  <h2 class="section-title">Dashboard settings</h2><form id="settings" class="panel editor-form">
  ${area('This week banner','weekly',cfg.weekly,360)}${field('Weekly update URL','weeklyUrl',cfg.weeklyUrl,'url',1000)}
  <div class="grid">${field('Tyler’s advocacy guidance URL','guide',cfg.guide,'url',1000)}${field('Guidance link label','guideLabel',cfg.guideLabel, 'text',100)}</div>
  <fieldset><legend>Missouri legislative calendar</legend><div class="grid">${Object.keys({prefile:1,start:1,passage:1,adjournment:1}).map(key=>field(humanDate(key),key,cfg.calendar[key],'date')).join('')}</div></fieldset>
  <details><summary>Edit scope-of-practice tracker</summary>${professions.map((name,index)=>{
    const row=cfg.scope.find(item=>item.profession===name)||{};
    return `<fieldset data-scope="${index}"><legend>${name}</legend>${checkbox('Show in tracker','show',Boolean(row.profession))}<div class="grid">${field('What they are seeking','seeking',row.seeking)}${field('Missouri status','mo',row.mo)}${field('Federal status','federal',row.federal)}${field('Related bill slugs, separated by commas','bills',row.bills)}${select('Threat level','threat',{high:'High',medium:'Medium',low:'Low'},row.threat||'low')}</div></fieldset>`;
  }).join('')}</details><div class="row"><button class="primary">Save dashboard settings</button><span class="error" role="status"></span></div></form></main>`,'editor');
  const editor=document.querySelector('#editor');
  const edit=(bill={},proposal)=>{
    editor.innerHTML=`<h2>${bill.id?'Edit bill':'Add a bill'}</h2>${bill.id?`<p class="small">${esc(bill.id)} · ${esc(bill.state)} · ${bill.verified?'Verified '+pretty(bill.verified):'Unverified'}</p>`:''}
    ${proposal?`<p class="notice">Review this proposed update against the official record. ${link('Official record',proposal.source)}</p>`:''}
    <form class="editor-form" id="bill-form">${field('Title','title',bill.title,'text',90)}${area('Member blurb','summary',bill.summary)}
    ${area('Why it matters in Missouri (optional)','impact',bill.impact,2400)}
    <div class="grid">${field('Bill number or docket','numbers',bill.numbers,'text',180)}${field('Session year','year',bill.year||centralDay().slice(0,4),'number')}
    ${select('Jurisdiction','jurisdiction',{mo:'Missouri',federal:'Federal'},bill.jurisdiction)}${select('Type','type',mapLabels(types),bill.type)}
    ${select('Category','category',categories,bill.category)}${select('Urgency','urgency',urgencies,bill.urgency||'medium')}
    ${select('Status','status',statuses,proposal?.suggestedStatus||bill.status||'proposed')}${field('Status line','statusText',proposal?.action||bill.statusText,'text',280)}</div>
    ${checkbox('Closed or decided','closed',bill.closed)}${checkbox('I verified status against the source today','verify',false)}
    <fieldset><legend>Specialties</legend><div class="grid">${Object.entries(specialties).map(([key,label])=>`<label><input type="checkbox" name="specialties" value="${key}" ${(bill.specialties||['all']).includes(key)?'checked':''}> ${label}</label>`).join('')}</div></fieldset>
    <fieldset><legend>Actions a physician can take (3–6 to publish)</legend>${Array.from({length:6},(_,index)=>{
      const step=bill.steps?.[index]||{};
      return `<details ${index<3||step.text?'open':''}><summary>Action ${index+1}</summary><div data-step class="grid">${field('Instruction','stepText',step.text,'text',360)}${select('Action type','stepType',actions,step.type||'other')}${field('Action link','stepUrl',step.url,'text',1000)}${field('Deadline','stepDeadline',step.deadline,'date')}</div></details>`;
    }).join('')}</fieldset>
    ${area('Who are MSMA’s allies','allies',bill.allies)}
    <div class="grid">${[['Official record','official',bill.official],['Verification source','source',proposal?.source||bill.source],['Bill text','billText',bill.billText],['Fiscal note','fiscal',bill.fiscal],['Sponsor name(s)','sponsors',bill.sponsors],['Sponsor page','sponsorUrl',bill.sponsorUrl],['Committee','committee',bill.committee],['Committee page','committeeUrl',bill.committeeUrl],['Related bill slugs, separated by commas','related',bill.related],['Open States bill ID (ocd-bill/UUID)','externalId',bill.externalId]].map(([label,key,value])=>field(label,key,value,['official','source','billText','fiscal','sponsorUrl','committeeUrl'].includes(key)?'url':'text',1000)).join('')}
    ${['introduced','lastAction','hearing','effective','comment','enactedOn'].map(key=>field(humanDate(key),key,key==='lastAction'?proposal?.date||bill[key]:key==='hearing'&&proposal?.hearingKnown?proposal.hearing:bill[key],'date')).join('')}</div>
    <div class="row">${!bill.state||bill.state==='draft'?'<button value="draft">Save draft</button>':''}<button class="primary" value="published">${proposal?'Approve and publish':'Publish bill'}</button>${bill.state==='published'?'<button value="retired">Retire bill</button>':''}${['published','retired'].includes(bill.state)?'<button value="hidden">Hide from members</button>':''}<span class="error" role="status"></span></div>
    </form>`;
    editor.querySelector('form').addEventListener('submit',async event=>{
      event.preventDefault();
      const state=event.submitter?.value;
      const form=event.target;
      const fields=new FormData(form);
      const body=Object.fromEntries(fields.entries());
      body.specialties=fields.getAll('specialties');
      body.closed=fields.has('closed');body.verify=fields.has('verify');
      if(state==='published'&&proposal&&!body.verify){form.querySelector('.error').textContent='Confirm verification before approving this proposal.';return;}
      body.steps=[...form.querySelectorAll('[data-step]')].map(step=>Object.fromEntries(['Text','Type','Url','Deadline'].map(key=>[key.toLowerCase(),step.querySelector('[name=step'+key+']').value])));
      for(const key of ['stepText','stepType','stepUrl','stepDeadline']) delete body[key];
      try{await api('editor/bill',{...body,id:bill.id,revision:bill.updated,state,proposal:proposal?.id});await admin();}
      catch(error){form.querySelector('.error').textContent=message(error);}
    });
  };
  edit();
  document.querySelector('.editor-list').parentElement.addEventListener('click',async event=>{
    const button=event.target.closest('button');
    if(!button) return;
    try{
      if(button.dataset.edit!==undefined){edit(data.bills.find(b=>b.id===button.dataset.edit));editor.scrollIntoView();}
      if(button.dataset.proposal){const p=data.proposals.find(p=>p.id===Number(button.dataset.proposal));edit(data.bills.find(b=>b.id===p.bill),p);editor.scrollIntoView();}
      if(button.dataset.dismiss){await api('editor/dismiss',{id:Number(button.dataset.dismiss)});await admin();}
    }catch(error){const note=document.createElement('p');note.className='error';note.textContent=message(error);button.after(note);}
  });
  document.querySelector('#settings').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.target;
    const fields=new FormData(form);
    const config=Object.fromEntries(['weekly','weeklyUrl','guide','guideLabel'].map(key=>[key,fields.get(key)]));
    config.calendar=Object.fromEntries(['prefile','start','passage','adjournment'].map(key=>[key,fields.get(key)]));
    config.scope=[...form.querySelectorAll('[data-scope]')].filter(node=>node.querySelector('[name=show]').checked).map(node=>({profession:professions[node.dataset.scope],...Object.fromEntries(['seeking','mo','federal','bills','threat'].map(key=>[key,node.querySelector('[name='+key+']').value]))}));
    try{await api('editor/settings',config);form.querySelector('[role=status]').textContent='Settings saved.';}
    catch(error){form.querySelector('[role=status]').textContent=message(error);}
  });
}
try{
  const user=await api('session');
  if(!user.role) showAccessForm();
  else if(location.pathname==='/admin'){
    if(user.role==='editor') await admin();
    else frame('<main id="main" class="shell content"><h1>Editor access required</h1><a href="/">Back to dashboard</a></main>',user.role);
  }else if(location.pathname==='/lookup') lookup(user.role);
  else if(location.pathname==='/about') about(user.role);
  else await dashboard(user.role);
}catch(error){
  frame(`<main id="main" class="shell content"><h1>Dashboard unavailable</h1><p role="alert">${esc(message(error))}</p><a href="/">Return to dashboard</a></main>`);
}
