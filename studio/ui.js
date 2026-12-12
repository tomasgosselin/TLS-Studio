'use strict';
const $=id=>document.getElementById(id);
const all=s=>[...document.querySelectorAll(s)];
const fmt=(n,d=0)=>Number(n).toLocaleString('fr-BE',{maximumFractionDigits:d});
const size=n=>n>=1e6?fmt(n/1e6,2)+' Mo':n>=1000?fmt(n/1000,2)+' ko':fmt(n)+' o';
const pct=(a,b)=>a===b?'0 %':!b?'—':(a>b?'+':'')+fmt(100*(a/b-1),2)+' %';
const escapeHTML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const modes={fresh:'REST pur',keep:'Keep-alive',ws:'WebSocket',storm:'Reconnexion'};
const names=['Classique','Échange hybride','Signature ML-DSA','Hybride + ML-DSA'];
const entries={direct:'API directe',reference:'Console externe',...Object.fromEntries(topology.proxies.map(k=>[k,topology.catalog[k][0]]))};
function routeName(p){
  if(p.sso)return entries[p.entry]+' · SSO'+(p.gateway?' + Kong':'')+' · '+topology.catalog[p.sessionStore??'redis'][0];
  return entries[p.entry]+(p.gateway?' + Kong':'');
}
const icons={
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
  modal('Remise à zéro','<p>Tu peux exporter tes mesures avant de continuer. Ce studio contient '+state.history.length+' essais.</p>'+
    '<button id="backupResults" '+(state.history.length?'':'disabled')+'>Exporter mes essais ↓</button>'+
    '<button id="resetPlan">Réinitialiser le plan uniquement</button>'+
    '<button id="clearRuns">Effacer les mesures…</button>'+
    '<button id="clearLab" class="danger">Nettoyer le laboratoire…</button>');
  $('backupResults').onclick=()=>save('essais.json',state.history);
  $('resetPlan').onclick=()=>{$('modal').close();$('reset').click();tab('lab');};
  function confirmReset(full){
    $('content').innerHTML='<p><b>Suppression définitive des '+state.history.length+' essais et de leurs rapports.</b> '+
      (full?'Le plan et le thème seront réinitialisés. Les ressources temporaires locales identifiées comme abandonnées par ce studio seront retirées.':'Le plan et le thème sont conservés.')+
      ' Les exports et les serveurs distants restent intacts.</p>'+
      (full&&!state.boxed?'<label><input id="removeEngine" type="checkbox"> Je souhaite aussi désinstaller Docker</label><p>Le nettoyage des caches, des images et la désinstallation nécessitent une confirmation séparée dans le terminal. Rien ne sera désinstallé par le navigateur.</p>':'')+
      '<label>Pour confirmer, recopie EFFACER<input id="resetText" autocomplete="off"></label>'+
      '<button class="danger" id="confirmReset" disabled>Confirmer la suppression</button><button id="cancelReset">Annuler</button>';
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
        $('content').innerHTML='<p>Historique effacé. '+result.removed+' laboratoire(s) temporaire(s) retiré(s).</p>'+
          (result.remote.length?'<p>Projets SSH à vérifier sur leur hôte · '+escapeHTML(result.remote.join(', '))+'</p>':'')+
          (full?'<p>Pour terminer depuis le dossier du dépôt, lance <code>'+command+'</code>. '+
            (state.boxed?'Cette commande arrête le studio et retire son volume local.':
            uninstall?'Le terminal demandera une confirmation explicite pour Docker sur Debian rootless.':'Tu peux conserver Docker et retirer uniquement les fichiers du studio.')+'</p>':'')+
          '<button id="doneReset">Terminer</button>';
        $('doneReset').onclick=()=>$('modal').close();
      }catch(e){toast(e.message);$('confirmReset').disabled=false;}
    };
  }
  $('clearRuns').onclick=()=>confirmReset(false);
  $('clearLab').onclick=()=>confirmReset(true);
};
$('guide').onclick=async()=>{
  modal('Vérifier mon installation','<p>Vérification de Node.js, OpenSSL, tar et Docker sur le poste du studio…</p>');
  try{
    const d=await checkInstallation();
    noDocker=!(d.docker&&d.daemon);
    render();
    const row=(ok,label)=>'<div class="installrow"><span class="tag '+(ok?'':'neutral')+'">'+(ok?'Prêt':'Absent')+'</span>'+label+'</div>';
    if($('modalTitle').textContent!=='Vérifier mon installation')return;
    $('content').innerHTML=row(true,'Node.js '+escapeHTML(d.node)+' · OpenSSL '+escapeHTML(d.tls))+
      row(d.pki,'Commande OpenSSL avec ML-DSA')+row(d.archive,'tar pour les exports et SSH')+
      row(d.docker,'Docker Compose')+row(d.daemon,'Moteur Docker Linux')+
      '<p><b>Pour commencer sur ce PC</b><br>'+(d.pki?'Modèle Découverte → Déployer et tester. Ce parcours fonctionne sans Docker.':'Installer OpenSSL 3.5+ ou définir OPENSSL_BIN, puis relancer le studio.')+'</p>'+
      '<p><b>Pour le banc SSO</b><br>'+(d.docker&&d.daemon?'Sélectionne le modèle Banc SSO · Docker. Le premier lancement inclut le téléchargement des images.':'Démarre Docker avec Compose et les conteneurs Linux ou exporte le projet pour un serveur Docker.')+'</p>'+
      '<p><b>Pour un serveur distant</b><br>'+(state.ssh?'Alias SSH configuré · '+escapeHTML(state.ssh)+'. La connexion est vérifiée au déploiement.':'Configure un alias OpenSSH puis lance le studio avec TLS_STUDIO_SSH défini sur cet alias. Aucun mot de passe à saisir ici.')+'</p>';
  }catch(e){$('content').textContent=e.message;}
};
$('help').onclick=()=>modal('Guide de l’atelier',
  '<p><b>1 · Choisis le parcours</b><br>Pour débuter, lance le modèle Découverte sur ton poste. Pour recréer le banc, sélectionne Banc SSO · Docker. Pour le construire toi-même, choisis Partir de zéro, puis glisse les blocs depuis le catalogue. Le bouton Compléter ajoute les dépendances manquantes.</p>'+
  '<p><b>2 · Essaie un autre composant</b><br>Sélectionne un autre proxy ou stockage pour remplacer celui du plan. Le bouton ↶ annule le dernier changement.</p>'+
  '<p><b>3 · Configure chaque liaison</b><br>Déplace un bloc à la souris ou avec les flèches. Retire-le avec ×. Clique sur un cadenas pour changer son profil. Le groupe détermine l’échange de clés et la signature détermine les certificats. SQLite est intégrée à l’API.</p>'+
  '<p><b>4 · Lance une comparaison</b><br>Choisis « 4 scénarios A/B » pour enchaîner les quatre trafics avec chaque profil. Le témoin utilise X25519 et ECDSA, à profondeur de chaîne identique. Les volumes TLS mesurés entre le client et le premier service excluent TCP, IP, Ethernet et les communications internes.</p>'+
  '<p>REST pur ouvre une connexion par appel. Keep-alive et WebSocket préparent les connexions avant la charge. Reconnexion relance tous les clients en même temps avec un écho par client.</p>'+
  '<p>Les services temporaires sont arrêtés après la mesure. L’historique local garde les 40 derniers essais.</p>');
async function api(route,body){
  const res=await fetch('/api/'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  if(!res.ok) throw Error((await res.json()).error||'Erreur du studio');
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
  const links=[['all',direct?'Clients → API':'Toutes les liaisons']];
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
  const choices=[['docker',noDocker||state.boxed?'Projet Docker à emporter':'Docker Compose local']];
  if(!topology.dockerProxies.includes(plan.entry)) choices.unshift(['native','Local · Node.js']);
  if(state.ssh) choices.push(['ssh','Docker via SSH · '+state.ssh]);
  if(ref) choices.splice(0,choices.length,['reference','Console externe']);
  if(!choices.some(([key])=>key===target)) target=choices[0][0];
  options('target',choices,target);
  $('notice').hidden=!(ref||target==='ssh'||target==='docker');
  $('notice').classList.toggle('ok',ref&&state.reference);
  $('notice').textContent=ref?(state.reference?'Console SSO disponible · 100 clients':'Démarre la console externe configurée.'):(target==='ssh'?'Trafic via tunnel SSH. Les latences incluent le tunnel.':plan.sso?'Docker Compose v2 · le premier lancement télécharge les images et prépare Keycloak.':'Docker Compose v2 requis sur ce poste.');
  const storm=plan.mode==='storm';
  $('suiteHint').textContent='4 scénarios A/B · 8 essais indépendants, 2 profils. A = X25519 + ECDSA. B = '+
    (campaign.profiles(plan).classical?'hybride + ML-DSA sur tous les liens (plan tout classique).':'les profils du plan.')+
    (storm?' Les autres scénarios utilisent '+plan.rate+' appels/s pendant '+plan.seconds+' s.':'');
  if(target==='docker'&&(state.boxed||noDocker))$('notice').textContent='Exporte le projet. Sur la machine Docker, extrais-le et lance start.cmd ou sh start.sh.';
  options('seconds',[...new Set([5,10,30,60,plan.seconds])].sort((a,b)=>a-b).map(n=>[n,n+' s']),plan.seconds);
  options('bytes',[...new Set([...(ref?[64,1024]:[64,256,1024,4096]),plan.bytes])].sort((a,b)=>a-b).map(n=>[n,n+' octets']),plan.bytes);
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

for(const field of ['clients','rate','seconds','bytes']) $(field).onchange=e=>{
  if(e.target.checkValidity() && +e.target.value>0)plan[field]=+e.target.value;
  else toast('Valeur hors limites');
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
    if(file.size>4096)throw Error('Sélectionne le fichier lab.json extrait du projet.');
    choose(await api('validate',{plan:JSON.parse(await file.text())}));
    if(plan.entry==='reference')checkRef();
  } catch(err){toast(err.message);}
};
$('export').onclick=()=>{
  const ref=plan.entry==='reference';
  modal('Exporter le laboratoire','<p>Le plan JSON peut être réimporté ici. '+
    (ref?'Le parcours SSO utilise le banc historique déjà déployé.':'Le projet autonome inclut Compose, les générateurs de certificats et de charge. Aucune clé privée dans l’archive.</p><p><b>Sur la machine Docker</b><br>Extrais le projet, puis ouvre <b>start.cmd</b> sous Windows ou lance <b>sh start.sh</b> sous Linux ou macOS. Pour arrêter les services, exécute <code>docker compose down --volumes</code> dans ce dossier.')+
    '</p><button id="json">Plan · lab.json</button>'+(ref?'':'<button id="bundle" class="primary">Projet Docker · tar.gz</button>'));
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
const kind=r=>'<span class="tag '+(r.plan.profile&3?'':'neutral')+'">'+names[r.plan.profile&3]+(r.plan.profile&4?' · CA':'')+'</span>';
function historyTable(){
  const local=state.history.length;
  const rows=local?state.history:archive.results.filter(r=>r.plan.profile===3&&r.plan.cipher==='AES');
  $('history').innerHTML='<div class="cardTop"><h2>'+icon('history')+(local?'Derniers essais':'Mesures de référence')+'</h2>'+
    (local?'<button id="historyDownload" class="text">Exporter les résultats ↓</button>':'<button id="showCompare" class="text">Comparer les 64 essais →</button>')+'</div>'+
    table(['Parcours','Profil client','Trafic','Échos','TLS en charge','p95','État',''],rows.slice(0,8).map((r,i)=>[
      routeName(r.plan),kind(r),modes[r.plan.mode],r.ok+' / '+r.offered,size(volume(r)),fmt(r.p95,2)+' ms',r.dropped||r.errors?'Pertes':'Réussi',
      '<button class="text" '+(state.busy?'disabled':'')+' data-load="'+i+'">Charger</button>']));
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
  return '<svg class="spark" viewBox="0 0 210 54" aria-label="Débit TLS en octets par seconde"><title>Pic mesuré · '+size(max)+'/s</title><polygon points="3,51 '+xy+' 207,51" fill="#e1f7ee"/><polyline fill="none" stroke="#06846d" stroke-width="2.2" points="'+xy+'"/></svg>';
}
function status() {
  const {current:r,busy,steps,error}=state;
  const portable=target==='docker'&&(state.boxed||noDocker);
  $('start').innerHTML=icon(busy?'stop':portable?'download':'play')+(busy?'Arrêter':portable?'Préparer le projet':plan.entry==='reference'?'Tester le SSO':'Déployer et tester');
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
  const active=state.index+'/'+state.total+' · '+(busy&&r?.phase==='Connexion SSO'?'Connexion SSO · '+(r.users||0)+' / '+r.plan.clients:steps.at(-1));
  const suiteRows=state.campaign?state.history.filter(row=>row.batch===state.batch):[];
  const elapsed=busy&&state.startedAt?Math.max(0,Math.floor((Date.now()-state.startedAt)/1000)):0;
  const logs=$('logs')?.open;
  const ab=state.history.slice(0,2);
  const pair=!busy&&state.total===2&&r&&ab.length===2&&ab.every(row=>row.batch===r.batch);
  const metrics=r?[[r.ok||0,'Échos réussis'],[fmt(r.rate||0,1),'Échos / s'],[size(volume(r)||0),'TLS en charge'],[r.p95==null?'—':fmt(r.p95,2)+' ms','Latence p95'],[r.handshakes||0,'Négociations'],[(r.errors||0)+(r.dropped||0),'Erreurs + pertes']]:[];
  $('live').innerHTML='<div class="cardTop"><h2>'+icon('pulse')+escapeHTML(active)+'</h2><span class="sub">'+(busy?elapsed+' s':r?modes[r.plan.mode]+' · '+names[r.plan.profile&3]:'')+'</span></div>'+
    (state.campaign?'<div class="runStrip">'+['A','B'].map(v=>campaign.modes.map((m,i)=>{
      const row=suiteRows.find(r=>r.variant===v&&r.plan.mode===m);
      const css=row?campaign.valid(row)?'passed':'failed':busy&&state.index===i+(v==='A'?1:5)?'running':'';
      return '<span class="'+css+'">'+v+' · '+modes[m]+'</span>';
    }).join('')).join('')+'</div>'+(suiteRows.length?'<button id="openReport" class="text">Voir le comparatif →</button>':''):'')+
    (r?'<div class="metricRow">'+metrics.map(([val,label])=>'<div><strong>'+val+'</strong><span class="sub">'+label+'</span></div>').join('')+spark(r.samples)+'</div>':'')+
    (error?'<p class="error">'+escapeHTML(error)+'</p>':'')+
    (r?'<p>'+(r.authBytes?'Connexion SSO · '+size(r.authBytes)+(r.users?' ('+fmt(r.users)+' / '+fmt(r.plan.clients)+' comptes)':'')+' &nbsp; ':'')+
      'Préparation · '+size(r.setupBytes||0)+(r.tx==null?'':' &nbsp; Envoi ↑ '+size(r.tx)+' &nbsp; Réception ↓ '+size(r.rx))+'</p>':'')+
    (pair?'<p class="info">'+(ab.some(a=>a.errors||a.dropped)?'Pertes détectées. Comparaison des volumes non concluante.':
    '<b>A → B</b> &nbsp; TLS en charge '+size(volume(ab[1]))+' → '+size(volume(ab[0]))+' ('+pct(volume(ab[0]),volume(ab[1]))+'). Préparation '+size(ab[1].setupBytes)+' → '+size(ab[0].setupBytes)+'.'+(r.authBytes?' Login '+size(ab[1].authBytes)+' → '+size(ab[0].authBytes)+'.':''))+'</p>':'')+
    '<details id="logs" '+(logs?'open':'')+'><summary>Journal du déploiement</summary><ol>'+steps.map(s=>'<li>'+escapeHTML(s)+'</li>').join('')+'</ol></details>';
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
    $('health').textContent=state.wsl?'Moteur WSL':state.boxed?'Studio Docker':'Moteur local';$('health').className='';
    if(!previous||previous.busy!==state.busy||previous.history[0]?.date!==state.history[0]?.date||previous.batch!==state.batch) {
      render();historyTable();
      if(state.campaign&&previous?.batch!==state.batch)reportView.refresh(state.batch);
      else reportView.refresh();
      if(previous?.busy&&!state.busy&&state.campaign&&state.steps.at(-1)==='Mesures enregistrées'&&!$('lab').hidden){
        reportView.refresh(state.batch);tab('compare');
      }
    } else if(state.busy)status();
  }catch{ $('health').textContent='Hors ligne';$('health').className='off';}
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
      $('start').textContent='Vérification de Docker…';
      let d;
      try {d=await checkInstallation();}
      catch(e){status();return toast('Vérification de Docker impossible · '+e.message);}
      noDocker=!(d.docker&&d.daemon);
      render();
    }
    if(noDocker||state.boxed){
      if(series){status();return toast('La campagne nécessite un moteur Docker disponible. Vérifie ton installation ou choisis un parcours local.');}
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
  $('bars').innerHTML='<h2>Volume TLS · émission et réception</h2><p>'+archive.settings.clients+' clients, '+(mode==='storm'?'une reconnexion simultanée par client':archive.settings.rate*archive.settings.seconds+' échanges à '+archive.settings.rate+' appels/s')+', échos de '+archive.settings.bytes+' octets.</p>'+
    rows.map((r,i)=>'<div class="barRow"><span>'+names[i]+'</span><div class="track"><div class="'+(!i?'base':'')+'" style="width:'+100*bytes(r)/max+'%"></div></div><strong>'+fmt(bytes(r))+' o</strong><span class="sub">'+(!i?'Témoin':pct(bytes(r),bytes(rows[0])))+'</span></div>').join('')+
    '<p class="info">La phase API inclut les nouvelles négociations en REST pur et en reconnexion. En keep-alive et WebSocket, l’ouverture est comptée dans la préparation.</p>';
  $('demoAdvice').innerHTML=demoAdvice(rows,phase,bytes);
  $('breakdown').innerHTML='<div class="cardTop"><h2>Détail par phase</h2><span class="sub">API directe · mTLS sans SSO</span></div>'+
    table(['Profil','Groupe','Signature','Login','Préparation','API','Cumul','p95 API'],rows.map(r=>[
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
    $('projection').textContent='Complète les hypothèses avec des entiers dans les limites proposées.';
    tutorial.updateCapacity();
    return;
  }
  const values=Object.fromEntries(fields.map(i=>[i.id,+i.value]));
  const {sessions,tx,rx}=projectLink(archive.AES,+$('capProfile').value,values);
  tutorial.updateCapacity({sessions,tx,rx,seconds:values.window});
  const worst=Math.max(tx.points,rx.points),total=Math.max(tx.total,rx.total);
  const meter=(label,m)=>'<div class="measure"><div class="line"><strong>'+label+'</strong><span>+'+fmt(m.mbps,4)+' Mbit/s</span></div>'+
    '<div class="track"><div class="base" style="width:'+m.used+'%"></div><div class="'+(m.points?'inc':'')+'" style="width:'+Math.min(100-m.used,m.points)+'%"></div></div>'+
    '<span class="sub">'+fmt(m.used,2)+' % mesurés ou supposés + '+fmt(m.points,4)+' points = '+fmt(m.total,4)+' % du lien</span></div>';
  $('projection').innerHTML='<h2>Surcoût estimé dans le sens le plus affecté</h2><div class="big">+'+fmt(worst,4)+' % du lien</div>'+
    '<p>'+fmt(sessions)+' ouvertures en '+fmt(values.window)+' s, soit '+fmt(sessions/values.window,2)+' par seconde en moyenne. Chaque nouvelle connexion ajoute environ '+fmt(tx.bytes)+' octets vers l’API et '+fmt(rx.bytes)+' octets au retour.</p>'+
    meter('Clients → API',tx)+meter('API → Clients',rx)+
    '<div class="info">'+(total>=100?'La projection atteint ou dépasse la capacité du lien. Vérifier la concurrence des flux et les pics sur les ports concernés.':
    'Le sens le plus chargé atteindrait '+fmt(total,3)+' % en moyenne sur cette fenêtre. Vérifie les pointes réelles avant de dimensionner les switchs.')+'</div>'+
    '<p><b>Hypothèses de calcul</b> · Surcoût moyen par appel REST pur du banc d’exemple, sous AES, comparaison avec X25519 + ECDSA à profondeur égale. Octets TLS supplémentaires × connexions × 8 ÷ secondes. Un lien full duplex se lit par sens.</p>'+
    '<p>Les deux groupes utilisent la même estimation mTLS par ouverture. Mets un groupe à zéro pour l’ignorer. Ne compte que les nouvelles connexions complètes, même si chacune transporte plusieurs appels. La reprise de session, les en-têtes réseau, les retransmissions et les flux internes sont exclus.</p>';
}
for(const b of all('[data-window]'))b.onclick=()=>{$('window').value=b.dataset.window;capacity();};
$('print').onclick=()=>window.print();

async function boot(){
  [state,archive]=await Promise.all([api('state'),api('data')]);
  options('cmode',Object.entries(modes),'fresh');
  options('capProfile',[1,2,3,5,6,7].map(p=>[p,names[p&3]+(p&4?' · avec intermédiaire':' · chaîne courte')]),3);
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
    if(t==='didacticiel')tutorial.start();
    else if(['lab','compare','capacity','learn'].includes(t))tab(t);
  };
  await poll();
  if(state.external)await checkRef();
}
document.addEventListener('DOMContentLoaded',()=>boot().catch(err=>toast(err.message)));
