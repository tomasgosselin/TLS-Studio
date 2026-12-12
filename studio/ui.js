'use strict';
const $=id=>document.getElementById(id);
const all=s=>[...document.querySelectorAll(s)];
const fmt=(n,d=0)=>Number(n).toLocaleString(i18n.locale,{maximumFractionDigits:d});
const size=n=>n>=1e6?fmt(n/1e6,2)+' '+t('unit.megabytes'):n>=1000?fmt(n/1000,2)+' '+t('unit.kilobytes'):fmt(n)+' '+t('unit.byte');
const pct=(a,b)=>a===b?'0 %':!b?'—':(a>b?'+':'')+fmt(100*(a/b-1),2)+' %';
const escapeHTML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let modes,names,entries;
function localLabels(){
  modes={fresh:t('mode.fresh'),keep:t('mode.keep'),ws:t('mode.ws'),storm:t('mode.storm')};
  names=[t('profile.classic'),t('profile.hybrid'),t('profile.dsa'),t('profile.both')];
  const titles={client:'clients',node:'catalog.node',api:'catalog.api',front:'catalog.front'};
  for(const [id,item] of Object.entries(topology.catalog)){
    if(titles[id])item[0]=t(titles[id]);
    const role=topology.dockerProxies.includes(id)?'docker':topology.stores.includes(id)?'store':id;
    item[1]=t('role.'+role);
  }
  editor.refreshLanguage();
  entries={direct:t('model.direct'),reference:t('model.external'),...Object.fromEntries(topology.proxies.map(k=>[k,topology.catalog[k][0]]))};
  options('cmode',Object.entries(modes),$('cmode').value||'fresh');
  options('capProfile',[1,2,3,5,6,7].map(p=>[p,names[p&3]+' · '+t(p&4?'chain.intermediate':'chain.short')]),$('capProfile').value||'3');
}
function routeName(p){
  if(p.sso)return entries[p.entry]+' · SSO'+(p.gateway?' + Kong':'')+' · '+topology.catalog[p.sessionStore??'redis'][0];
  return entries[p.entry]+(p.gateway?' + Kong':'');
}
const icons={
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z',
  cap:'M2 9l10-5 10 5-10 5L2 9Zm4 2v5q6 5 12 0v-5m4-2v7',
  book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5',
  moon:'M20.8 14.2a9.3 9.3 0 0 1-11-11 9.4 9.4 0 1 0 11 11Z',
  blocks:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  bars:'M4 20v-7h4v7z M10 20V4h4v16z M16 20V9h4v11z',
  gauge:'M3 18a10 10 0 1 1 18 0H3z M12 14l5-6 M6 13h1 M12 6v1',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2l-2 2v1 M12 17v.2',
  upload:'M4 15v5h16v-5 M12 15V3m-5 5 5-5 5 5',download:'M4 15v5h16v-5 M12 3v12m-5-5 5 5 5-5',
  play:'M6 4v16l13-8Z', stop:'M5 5h14v14H5Z',
  network:'M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M6 16v-4h12v4 M12 8v4',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  sliders:'M3 6h3m4 0h11 M3 12h11m4 0h3 M3 18h5m4 0h9 M6 4h4v4H6z M14 10h4v4h-4z M8 16h4v4H8z',
  reload:'M3 4v6h6 M4 9a9 9 0 1 1 0 7',
  repeat:'M3 9V7h16l-3-3m3 3-3 3 M21 15v2H5l3 3m-3-3 3-3',
  link:'M10 8l3-3a5 5 0 0 1 7 7l-4 4 M14 16l-3 3a5 5 0 0 1-7-7l4-4 M8 16l8-8',
  pulse:'M2 12h5l3-9 4 18 3-9h5',bolt:'M14 2 4 14h7l-1 8 10-13h-7z',
  client:'M2 4h20v13H2z M8 21h8m-4-4v4 M6 8h6 M6 12h3',
  proxy:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6z M8 12l3 3 5-6',
  api:'M8 3H4v18h4 M16 3h4v18h-4 M10 8l-3 4 3 4 M14 8l3 4-3 4',
  db:'M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0v12a9 3.5 0 0 0 18 0V6 M3 12a9 3.5 0 0 0 18 0',
  history:'M3 5v5h5 M3 10a9 9 0 1 1 1 7 M12 7v5l4 2'
};
function icon(name,n=18){return '<svg aria-hidden="true" viewBox="0 0 24 24" width="'+n+'" height="'+n+'" fill="'+(['play','stop'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>';}
all('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon));
let plan,state,archive,target='native',zoom=1,link='all',timer,toasting,noDocker=false;
function toast(message){
  $('toast').textContent=message;
  $('toast').hidden=false;
  clearTimeout(toasting);
  toasting=setTimeout(()=>$('toast').hidden=true,6000);
}
function modal(title,html){
  $('modalTitle').textContent=title;
  $('content').innerHTML=html;
  $('modal').showModal();
}
$('dismiss').onclick=()=>$('modal').close();
$('cleanup').onclick=()=>{
  const command=state.wsl?'reset-wsl.cmd':state.boxed?'docker compose down --volumes':'node studio/reset-cli.js';
  modal(t('reset.title'),'<p>'+h('reset.before',{count:fmt(state.history.length)})+'</p>'+
    '<button id="backupResults" '+(state.history.length?'':'disabled')+'>'+h('reset.export')+'</button>'+
    '<button id="resetPlan">'+h('reset.plan')+'</button>'+
    '<button id="clearRuns">'+h('reset.clear')+'</button>'+
    '<button id="clearLab" class="danger">'+h('reset.full')+'</button>');
  $('backupResults').onclick=()=>save('essais.json',state.history);
  $('resetPlan').onclick=()=>{$('modal').close();$('reset').click();tab('lab');};
  function confirmReset(full){
    $('content').innerHTML='<p><b>'+h('reset.permanent',{count:fmt(state.history.length)})+'</b> '+
      h(full?'reset.all':'reset.keep')+' '+h('reset.safe')+'</p>'+
      (full&&!state.boxed?'<label><input id="removeEngine" type="checkbox"> '+h('reset.uninstall')+'</label><p>'+h('reset.separate')+'</p>':'')+
      '<label>'+h('reset.type',{word:'EFFACER'})+'<input id="resetText" autocomplete="off"></label>'+
      '<button class="danger" id="confirmReset" disabled>'+h('reset.confirm')+'</button><button id="cancelReset">'+h('reset.cancel')+'</button>';
    $('resetText').oninput=()=>{$('confirmReset').disabled=$('resetText').value!=='EFFACER';};
    $('cancelReset').onclick=()=>$('modal').close();
    $('confirmReset').onclick=async()=>{
      const uninstall=$('removeEngine')?.checked;
      $('confirmReset').disabled=true;
      try{
        const result=await api('reset',{scope:full?'full':'history',confirm:$('resetText').value});
        state=await api('state');
        if(full){
          tutorial.reset();
          editor.clearUndo();choose(state.defaults);editor.clearUndo();$('ab').checked=true;
          try{localStorage.removeItem('tls-studio-theme');}catch{}
          document.querySelector('[data-theme-choice=dark]').click();
        }
        render();historyTable();reportView.refresh('example');tab('lab');
        $('content').innerHTML='<p>'+h('reset.done',{count:fmt(result.removed)})+'</p>'+
          (result.remote.length?'<p>'+h('reset.remote')+' · '+escapeHTML(result.remote.join(', '))+'</p>':'')+
          (full?'<p>'+h('reset.finish')+' <code>'+command+'</code>. '+
            h(state.boxed?'reset.container':uninstall?'reset.debian':'reset.files')+'</p>':'')+
          '<button id="doneReset">'+h('reset.close')+'</button>';
        $('doneReset').onclick=()=>$('modal').close();
      }catch(e){toast(e.message);$('confirmReset').disabled=false;}
    };
  }
  $('clearRuns').onclick=()=>confirmReset(false);
  $('clearLab').onclick=()=>confirmReset(true);
};
$('guide').onclick=async()=>{
  modal(t('setup.title'),'<p>'+h('setup.checking')+'</p>');
  try{
    const d=await checkInstallation();
    noDocker=!(d.docker&&d.daemon);
    render();
    const row=(ok,label)=>'<div class="installrow"><span class="tag '+(ok?'':'neutral')+'">'+h(ok?'status.ready':'status.absent')+'</span>'+label+'</div>';
    if($('modalTitle').textContent!==t('setup.title'))return;
    $('content').innerHTML=row(true,'Node.js '+escapeHTML(d.node)+' · OpenSSL '+escapeHTML(d.tls))+
      row(d.pki,h('setup.pki'))+row(d.archive,h('setup.tar'))+
      row(d.docker,'Docker Compose')+row(d.daemon,h('setup.engine'))+
      '<p><b>'+h('setup.start')+'</b><br>'+h(d.pki?'setup.local':'setup.openssl')+'</p>'+
      '<p><b>'+h('setup.sso')+'</b><br>'+h(d.docker&&d.daemon?'setup.images':'setup.docker')+'</p>'+
      '<p><b>'+h('setup.remote')+'</b><br>'+h(state.ssh?'setup.alias':'setup.ssh',{alias:state.ssh})+'</p>';
  }catch(e){$('content').textContent=e.message;}
};
$('help').onclick=()=>modal(t('help.title'),
  [['help.first','help.design'],['help.second','help.swap'],['help.third','help.settings'],['help.fourth','help.compare']]
    .map(([title,copy])=>'<p><b>'+h(title)+'</b><br>'+h(copy)+'</p>').join('')+
  '<p>'+h('help.modes')+'</p><p>'+h('help.history')+'</p>');
async function api(route,body){
  const res=await fetch('/api/'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  if(!res.ok)throw Error(i18n.server((await res.json()).error||t('status.error')));
  return route==='export'?res.blob():res.json();
}
const checkInstallation=()=>api('check',{});
function save(filename,obj) {
  const blob=obj instanceof Blob?obj:new Blob([JSON.stringify(obj,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.download=filename;a.href=URL.createObjectURL(blob);a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function options(id,values,value) {
  $(id).replaceChildren(...values.map(([k,label])=>new Option(label,k)));
  $(id).value=value;
}
function tab(name) {
  tutorial.beforeTab(name);
  for(const t of ['lab','compare','capacity','learn']) $(t).hidden=t!==name;
  all('nav button').forEach(b=>{
    b.classList.toggle('active',b.dataset.tab===name);
    if(b.dataset.tab===name)b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  });
  if(name==='lab')draw();
  if(name==='compare')reportView.refresh();
  if(location.hash!=='#'+name) history.pushState(null,'','#'+name);
  window.scrollTo(0,0);
}
all('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
function draw(){editor.draw();tutorial.showNode();}
function render(){
  const ref=plan.entry==='reference',direct=plan.entry==='direct';
  const single=ref||direct;
  const links=[['all',direct?t('clients')+' → API':t('target.links')]];
  if(!single)for(const [a,b,k] of editor.analysis().edges){
    if(k)links.push([k,topology.catalog[a][0]+' → '+topology.catalog[b][0]]);
  }
  if(!links.some(([k])=>k===link))link='all';
  options('link',links,link);
  $('link').disabled=single;
  const p=link==='all'?plan.profile:topology.link(plan,link);
  $('group').value=p&1;$('sign').value=p&2;$('depth').value=p&4;
  for(const key of ['cipher','clients','rate']) $(key).value=plan[key];
  editor.palette();
  const choices=[['docker',t(noDocker||state.boxed?'target.dockerExport':'target.docker')]];
  if(!topology.dockerProxies.includes(plan.entry)) choices.unshift(['native',t('target.native')]);
  if(state.ssh)choices.push(['ssh',t('target.ssh',{alias:state.ssh})]);
  if(ref)choices.splice(0,choices.length,['reference',t('model.external')]);
  if(!choices.some(([key])=>key===target)) target=choices[0][0];
  options('target',choices,target);
  $('notice').hidden=!(ref||target==='ssh'||target==='docker');
  $('notice').classList.toggle('ok',ref&&state.reference);
  $('notice').textContent=t(ref?(state.reference?'target.online':'target.offline'):(target==='ssh'?'target.tunnel':plan.sso?'target.first':'target.required'));
  const storm=plan.mode==='storm';
  $('suiteHint').textContent=t('lab.hint',{profile:t(campaign.profiles(plan).classical?'lab.fallback':'lab.selected')})+
    (storm?' '+t('lab.others',{rate:fmt(plan.rate),seconds:fmt(plan.seconds)}):'');
  if(target==='docker'&&(state.boxed||noDocker))$('notice').textContent=t('target.export');
  options('seconds',[...new Set([5,10,30,60,plan.seconds])].sort((a,b)=>a-b).map(n=>[n,n+' s']),plan.seconds);
  options('bytes',[...new Set([...(ref?[64,1024]:[64,256,1024,4096]),plan.bytes])].sort((a,b)=>a-b).map(n=>[n,fmt(n)+' '+t('unit.bytes')]),plan.bytes);
  $('rate').disabled=ref||storm;
  $('seconds').disabled=storm;
  $('clients').disabled=ref;
  $('ab').disabled=!editor.analysis().edges.some(e=>e[2]&&(topology.link(plan,e[2])&3));
  if($('ab').disabled) $('ab').checked=false;
  all('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===plan.mode);b.setAttribute('aria-pressed',b.dataset.mode===plan.mode);});
  draw();status();
}
function choose(next){
  plan=structuredClone(next);zoom=1;
  editor.load(plan);
  target='native';render();
}
editor.bind();
$('link').onchange=e=>{
  link=e.target.value;
  if(link==='all'){editor.remember();plan.upstream=plan.profile;delete plan.profiles;}
  render();
};
for(const key of ['group','sign','depth']) $(key).onchange=()=>{
  editor.remember();
  const p=+$('group').value + +$('sign').value + +$('depth').value;
  if(link==='all'){plan.profile=p;plan.upstream=p;delete plan.profiles;}
  else if(link==='profile')plan.profile=p;
  else plan.profiles={...plan.profiles,[link]:p};
  render();
};
$('cipher').onchange=e=>{plan.cipher=e.target.value;};
$('target').onchange=e=>{target=e.target.value;render();};

// A select can change before a number input blurs (e.g. keyboard or assistive input).
for(const field of ['clients','rate'])$(field).oninput=e=>{
  if(e.target.validity.valid&&+e.target.value>0)plan[field]=+e.target.value;
};
for(const field of ['clients','rate','seconds','bytes']) $(field).onchange=e=>{
  if(e.target.checkValidity() && +e.target.value>0)plan[field]=+e.target.value;
  else toast(t('status.range'));
  render();
};
all('[data-mode]').forEach(b=>b.onclick=()=>{plan.mode=b.dataset.mode;render();});
$('in').onclick=()=>{zoom=Math.min(1.45,zoom+.1);draw();};
$('out').onclick=()=>{zoom=Math.max(.65,zoom-.1);draw();};
$('fit').onclick=()=>{zoom=1;draw();};
new ResizeObserver(draw).observe($('map'));
$('reset').onclick=()=>{choose(state.defaults);$('ab').checked=true;};
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  try {
    if(file.size>4096)throw Error(t('export.select'));
    choose(await api('validate',{plan:JSON.parse(await file.text())}));
    if(plan.entry==='reference')checkRef();
  } catch(err){toast(err.message);}
};
$('export').onclick=()=>{
  const ref=plan.entry==='reference';
  modal(t('export.title'),'<p>'+h('export.import')+' '+
    (ref?h('export.external'):h('export.contents')+'</p><p><b>'+h('export.host')+'</b><br>'+h('export.instructions'))+
    '</p><button id="json">'+h('export.plan')+'</button>'+(ref?'':'<button id="bundle" class="primary">'+h('export.docker')+'</button>'));
  $('json').onclick=()=>save('lab.json',plan);
  if(!ref)$('bundle').onclick=async()=>{
    try{save('tls-studio.tar.gz',await api('export',{plan}));$('modal').close();}catch(e){$('modal').close();toast(e.message);}
  };
};
function table(head,rows){
  return '<div class="scroll"><table><thead><tr>'+head.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
const volume=r=>r.loadBytes??(r.rx+r.tx);
const kind=r=>'<span class="tag '+(r.plan.profile&3?'':'neutral')+'">'+escapeHTML(names[r.plan.profile&3])+(r.plan.profile&4?' · CA':'')+'</span>';
function historyTable(){
  const local=state.history.length;
  const rows=local?state.history:archive.results.filter(r=>r.plan.profile===3&&r.plan.cipher==='AES');
  $('history').innerHTML='<div class="cardTop"><h2>'+icon('history')+h(local?'history.title':'history.example')+'</h2>'+
    (local?'<button id="historyDownload" class="text">'+h('history.download')+'</button>':'<button id="showCompare" class="text">'+h('history.compare')+'</button>')+'</div>'+
    table([h('history.path'),h('history.client'),h('traffic'),h('history.echo'),h('history.volume'),'p95',h('history.state'),''],rows.slice(0,8).map((r,i)=>[
      escapeHTML(routeName(r.plan)),kind(r),escapeHTML(modes[r.plan.mode]),fmt(r.ok)+' / '+fmt(r.offered),size(volume(r)),fmt(r.p95,2)+' ms',h(r.dropped||r.errors?'history.loss':'history.success'),
      '<button class="text" '+(state.busy?'disabled':'')+' data-load="'+i+'">'+h('history.load')+'</button>']));
  if(local)$('historyDownload').onclick=()=>save('essais.json',rows);
  else $('showCompare').onclick=()=>tab('compare');
  all('[data-load]').forEach(b=>b.onclick=()=>{
    choose(rows[+b.dataset.load].plan);
    if(plan.entry==='reference') checkRef();
    scrollTo({top:0,behavior:'smooth'});
  });
}
function spark(samples){
  if(!samples?.length)return '';
  const max=Math.max(1,...samples.map(s=>s.bytesPerSec));
  const xy=samples.map((s,i)=>[i*204/Math.max(1,samples.length-1)+3,49-43*s.bytesPerSec/max].join(',')).join(' ');
  return '<svg class="spark" viewBox="0 0 210 54" aria-label="'+h('live.rate')+'"><title>'+h('live.peak',{size:size(max)})+'</title><polygon points="3,51 '+xy+' 207,51" fill="#e1f7ee"/><polyline fill="none" stroke="#06846d" stroke-width="2.2" points="'+xy+'"/></svg>';
}
function status() {
  const {current:r,busy,steps,error}=state;
  const portable=target==='docker'&&(state.boxed||noDocker);
  $('start').innerHTML=icon(busy?'stop':portable?'download':'play')+h(busy?'status.stop':portable?'status.project':plan.entry==='reference'?'status.testSSO':'lab.start');
  $('start').classList.toggle('stop',busy);
  $('start').disabled=!busy&&(!editor.ready()||(plan.entry==='reference'&&!state.reference));
  $('export').disabled=!editor.ready()||busy;
  $('suite').disabled=busy||$('start').disabled||portable;
  tutorial.updateLab();
  $('cleanup').disabled=busy;
  all('fieldset').forEach(el=>el.disabled=busy);
  for (const id of ['entry','reset','import']) $(id).disabled=busy;
  $('live').hidden=!steps.length;
  if(!steps.length)return;
  const active=state.index+'/'+state.total+' · '+(busy&&r?.phase==='Connexion SSO'?t('metric.auth')+' · '+(r.users||0)+' / '+r.plan.clients:i18n.server(steps.at(-1)));
  const suiteRows=state.campaign?state.history.filter(row=>row.batch===state.batch):[];
  const elapsed=busy&&state.startedAt?Math.max(0,Math.floor((Date.now()-state.startedAt)/1000)):0;
  const logs=$('logs')?.open;
  const ab=state.history.slice(0,2);
  const pair=!busy&&state.total===2&&r&&ab.length===2&&ab.every(row=>row.batch===r.batch);
  const metrics=r?[[fmt(r.ok||0),h('live.success')],[fmt(r.rate||0,1),h('live.eps')],[size(volume(r)||0),h('history.volume')],[r.p95==null?'—':fmt(r.p95,2)+' ms',h('metric.latency')],[fmt(r.handshakes||0),h('live.handshakes')],[fmt((r.errors||0)+(r.dropped||0)),h('live.errors')]]:[];
  $('live').innerHTML='<div class="cardTop"><h2>'+icon('pulse')+escapeHTML(active)+'</h2><span class="sub">'+(busy?elapsed+' s':r?escapeHTML(modes[r.plan.mode]+' · '+names[r.plan.profile&3]):'')+'</span></div>'+
    (state.campaign?'<div class="runStrip">'+['A','B'].map(v=>campaign.modes.map((m,i)=>{
      const row=suiteRows.find(r=>r.variant===v&&r.plan.mode===m);
      const css=row?campaign.valid(row)?'passed':'failed':busy&&state.index===i+(v==='A'?1:5)?'running':'';
      return '<span class="'+css+'">'+v+' · '+escapeHTML(modes[m])+'</span>';
    }).join('')).join('')+'</div>'+(suiteRows.length?'<button id="openReport" class="text">'+h('live.see')+'</button>':''):'')+
    (r?'<div class="metricRow">'+metrics.map(([val,label])=>'<div><strong>'+val+'</strong><span class="sub">'+label+'</span></div>').join('')+spark(r.samples)+'</div>':'')+
    (error?'<p class="error">'+escapeHTML(i18n.server(error))+'</p>':'')+
    (r?'<p>'+(r.authBytes?h('metric.auth')+' · '+size(r.authBytes)+(r.users?' ('+h('live.accounts',{users:fmt(r.users),total:fmt(r.plan.clients)})+')':'')+' &nbsp; ':'')+
      h('metric.setup')+' · '+size(r.setupBytes||0)+(r.tx==null?'':' &nbsp; '+h('live.sent')+' '+size(r.tx)+' &nbsp; '+h('live.received')+' '+size(r.rx))+'</p>':'')+
    (pair?'<p class="info">'+(ab.some(a=>a.errors||a.dropped)?h('live.loss'):
    '<b>A → B</b> &nbsp; '+h('history.volume')+' '+size(volume(ab[1]))+' → '+size(volume(ab[0]))+' ('+pct(volume(ab[0]),volume(ab[1]))+'). '+h('metric.setup')+' '+size(ab[1].setupBytes)+' → '+size(ab[0].setupBytes)+'.'+(r.authBytes?' '+h('sample.login')+' '+size(ab[1].authBytes)+' → '+size(ab[0].authBytes)+'.':''))+'</p>':'')+
    '<details id="logs" '+(logs?'open':'')+'><summary>'+h('live.logs')+'</summary><ol>'+steps.map(s=>'<li>'+escapeHTML(i18n.server(s))+'</li>').join('')+'</ol></details>';
}
$('live').onclick=e=>{if(e.target.id==='openReport'){reportView.refresh(state.batch);tab('compare');}};
async function checkRef(){
  const {online}=await api('reference');
  state.reference=online;
  if(plan.entry==='reference')render();
}
async function poll(){
  clearTimeout(timer);
  try{
    const previous=state;
    state=await api('state');
    healthLabel(true);
    if(!previous||previous.busy!==state.busy||previous.history[0]?.date!==state.history[0]?.date||previous.batch!==state.batch) {
      render();historyTable();
      if(state.campaign&&previous?.batch!==state.batch)reportView.refresh(state.batch);
      else reportView.refresh();
      if(previous?.busy&&!state.busy&&state.campaign&&state.steps.at(-1)==='Mesures enregistrées'&&!$('lab').hidden){
        reportView.refresh(state.batch);tab('compare');
      }
    } else if(state.busy)status();
  }catch{healthLabel(false);}
  timer=setTimeout(poll,state.busy?400:3500);
}
$('start').onclick=()=>run(false);
$('suite').onclick=()=>run(true);
async function run(series){
  const stop=state.busy;
  if(series&&stop)return;
  tutorial.pause();
  $('suite').disabled=true;
  if(!stop && target==='docker'){
    if(!state.boxed){
      $('start').disabled=true;
      $('start').textContent=t('status.docker');
      let d;
      try {d=await checkInstallation();}
      catch(e){status();return toast(t('status.failed',{error:e.message}));}
      noDocker=!(d.docker&&d.daemon);
      render();
    }
    if(noDocker||state.boxed){
      if(series){status();return toast(t('status.needDocker'));}
      $('export').click();return;
    }
  }
  try{
    $('start').disabled=true;
    await api(stop?'stop':'run',stop?{}:{plan,target,compare:$('ab').checked,campaign:series});
    await poll();
    if(!stop)$('live').scrollIntoView({behavior:'smooth',block:'center'});
  }catch(e){toast(e.message);status();}
};
function compare() {
  const phase=$('phase').value,mode=$('cmode').value;
  const rows=archive.results.filter(r=>r.plan.mode===mode && r.plan.cipher===$('ccipher').value && (r.plan.profile&4)===+$('cdepth').value).sort((a,b)=>a.plan.profile-b.plan.profile);
  const bytes=r=>({load:volume(r),auth:r.authBytes,setup:r.setupBytes,total:r.authBytes+r.setupBytes+volume(r)})[phase];
  const max=Math.max(1,...rows.map(bytes));
  tutorial.updateExample(rows);
  const settings=archive.settings;
  const summary=h(mode==='storm'?'sample.burst':'sample.calls',{clients:fmt(settings.clients),size:fmt(settings.bytes),
    count:fmt(settings.rate*settings.seconds),rate:fmt(settings.rate)});
  $('bars').innerHTML='<h2>'+h('sample.volume')+'</h2><p>'+summary+'</p>'+
    rows.map((r,i)=>'<div class="barRow"><span>'+escapeHTML(names[i])+'</span><div class="track"><div class="'+(!i?'base':'')+'" style="width:'+100*bytes(r)/max+'%"></div></div><strong>'+fmt(bytes(r))+' '+h('unit.byte')+'</strong><span class="sub">'+(!i?h('sample.control'):pct(bytes(r),bytes(rows[0])))+'</span></div>').join('')+
    '<p class="info">'+h('sample.note')+'</p>';
  $('demoAdvice').innerHTML=demoAdvice(rows,phase,bytes);
  $('breakdown').innerHTML='<div class="cardTop"><h2>'+h('sample.details')+'</h2><span class="sub">'+h('sample.scope')+'</span></div>'+
    table([h('sample.profile'),h('sample.group'),h('lab.signature'),h('sample.login'),h('metric.setup'),'API',h('sample.total'),'p95 API'],rows.map(r=>[
      kind(r),r.plan.profile&1?'X25519 + ML-KEM':'X25519',r.plan.profile&2?'ML-DSA-65':'ECDSA',size(r.authBytes),size(r.setupBytes),size(volume(r)),size(r.authBytes+r.setupBytes+volume(r)),fmt(r.p95,2)+' ms']));
}
function capacity(){
  const fields=all('#assumptions input');
  for(const b of all('[data-window]')){
    const active=b.dataset.window===$('window').value;
    b.classList.toggle('active',active);
    b.setAttribute('aria-pressed',String(active));
  }
  if(fields.some(i=>!i.value||!i.checkValidity())){
    $('projection').textContent=t('capacity.invalid');
    tutorial.updateCapacity();
    return;
  }
  const values=Object.fromEntries(fields.map(i=>[i.id,+i.value]));
  const {sessions,tx,rx}=projectLink(archive.AES,+$('capProfile').value,values);
  tutorial.updateCapacity({sessions,tx,rx,seconds:values.window});
  const worst=Math.max(tx.points,rx.points),total=Math.max(tx.total,rx.total);
  const meter=(label,m)=>'<div class="measure"><div class="line"><strong>'+label+'</strong><span>+'+fmt(m.mbps,4)+' Mbit/s</span></div>'+
    '<div class="track"><div class="base" style="width:'+m.used+'%"></div><div class="'+(m.points?'inc':'')+'" style="width:'+Math.min(100-m.used,m.points)+'%"></div></div>'+
    '<span class="sub">'+h('capacity.usage',{used:fmt(m.used,2),extra:fmt(m.points,4),total:fmt(m.total,4)})+'</span></div>';
  $('projection').innerHTML='<h2>'+h('capacity.title')+'</h2><div class="big">'+h('capacity.share',{increase:fmt(worst,4)})+'</div>'+
    '<p>'+h('capacity.openings',{count:fmt(sessions),seconds:fmt(values.window),rate:fmt(sessions/values.window,2),sent:fmt(tx.bytes),received:fmt(rx.bytes)})+'</p>'+
    meter(h('clients')+' → API',tx)+meter('API → '+h('clients'),rx)+
    '<div class="info">'+h(total>=100?'capacity.limit':'capacity.peak',{percent:fmt(total,3)})+'</div>'+
    '<p><b>'+h('capacity.basis')+'</b> · '+h('capacity.method')+'</p><p>'+h('capacity.limits')+'</p>';
}
for(const b of all('[data-window]'))b.onclick=()=>{$('window').value=b.dataset.window;capacity();};
$('print').onclick=()=>window.print();

function healthLabel(online){
  $('health').textContent=t(!online?'status.offline':state.wsl?'status.wsl':state.boxed?'status.boxed':'status.native');
  $('health').classList.toggle('off',!online);
}
async function boot(){
  const [initial,data,languages]=await Promise.all([api('state'),api('data'),api('languages')]);
  state=initial;
  archive=data;
  i18n.init(languages,()=>{
    localLabels();
    healthLabel(!$('health').classList.contains('off'));
    $('toast').hidden=true;
    render();
    historyTable();
    reportView.refresh();
    compare();
    capacity();
    lesson.refreshLanguage();
    tutorial.refreshLanguage();
  });
  localLabels();
  document.body.hidden=false;
  all('.filter select').forEach(el=>el.onchange=compare);
  $('assumptions').oninput=capacity;
  $('entry').querySelector('[value=reference]').hidden=!state.external;
  choose(state.busy&&state.activePlan?state.activePlan:state.defaults);
  if(state.busy){target=state.activeTarget;render();}
  $('ab').checked=!state.busy||state.total===2;
  historyTable();compare();capacity();reportView.refresh();
  const lesson=teach();
  tutorial.init(lesson);
  window.onhashchange=()=>{
    const t=location.hash.slice(1);
    if(['tour','didacticiel'].includes(t))tutorial.start();
    else if(['lab','compare','capacity','learn'].includes(t))tab(t);
  };
  await poll();
  if(state.external)await checkRef();
}
document.addEventListener('DOMContentLoaded',()=>boot().catch(err=>{
  if(document.body.hidden)document.body.textContent='TLS Studio · '+err.message;
  else toast(err.message);
  document.body.hidden=false;
}));
