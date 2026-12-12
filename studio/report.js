'use strict';

function demoAdvice(rows,phase,value){
  const [a,k,s,b]=rows;
  if(phase==='auth')return '<p>Cette expérience relie le générateur directement à une API. Aucun compte SSO n’intervient. Une connexion mTLS authentifie quand même les deux extrémités.</p>';
  const diff=value(b)-value(a);
  const scope={load:'les échanges API',total:'la session complète',setup:'la préparation'}[phase];
  const note=diff===0?'Les deux profils ont le même volume pour cette phase.':
    'Le passage au profil hybride avec ML-DSA change le volume de '+fmt(diff)+' octets ('+pct(value(b),value(a))+').';
  return '<p><b>Pour '+scope+'</b> · '+note+' '+(a.handshakes?
    'La mesure de charge inclut '+a.handshakes+' négociations mTLS.':
    'Les connexions sont déjà ouvertes en charge. Regarde aussi la phase de préparation.')+'</p>'+
    '<p>En changeant uniquement l’échange de clés, l’écart est de '+fmt(value(k)-value(a))+' octets. En remplaçant uniquement les signatures, il est de '+fmt(value(s)-value(a))+' octets. Ces écarts dépendent du logiciel et de la chaîne choisis.</p>';
}
const reportView=(()=>{
  let groups=new Map();
  const source=$('reports');
  const label=p=>routeName(p)+' · '+p.clients+' clients';
  const unit=(metric,n)=>metric==='p95'?fmt(n,2)+' ms':metric==='handshakes'?fmt(n):size(n);
  const diff=(metric,a,b)=>a===b?'Identique':a===0?'+'+unit(metric,b):pct(b,a);
  const value=campaign.bytes;
  function refresh(preferred){
    groups=campaign.groups(state.history);
    if(state.busy&&state.campaign&&!groups.has(state.batch))groups=new Map([[state.batch,[]],...groups]);
    const items=[...groups].map(([key,rows])=>{
      const when=rows.length?new Date(rows.at(-1).date).toLocaleString('fr-BE',{dateStyle:'short',timeStyle:'medium'}):'En cours';
      return [key,when+' · '+label(rows[0]?.plan??state.activePlan)+' · '+rows.length+'/8'];
    });
    const wanted=preferred||source.value;
    items.push(['example','Exemple public · API directe · 64 essais']);
    options('reports',items,items.some(([k])=>k===wanted)?wanted:items[0][0]);
    renderReport();
  }
  function chart(pairs,metric){
    const max=Math.max(1,...pairs.flatMap(pair=>[pair.a,pair.b].filter(Boolean).map(r=>value(r,metric)||0)));
    const bar=(r,variant)=>{
      if(!r)return '<div class="barpair"><b>'+variant+'</b><div class="track"></div><strong>—</strong></div>';
      const n=value(r,metric);
      const exact=Number.isFinite(n)?String(n):'—';
      return '<div class="barpair" title="'+exact+'"><b>'+variant+'</b><div class="track"><div class="'+(variant==='A'?'base':'')+
        '" style="width:'+100*(n||0)/max+'%"></div></div><strong>'+unit(metric,n)+'</strong></div>';
    };
    return '<div class="chartGrid">'+pairs.map(({a,b,mode,status})=>{
      const delta=status==='ok'?diff(metric,value(a,metric),value(b,metric)):status==='pending'?'Incomplet':'Non concluant';
      return '<section class="pair"><div class="line"><strong>'+modes[mode]+'</strong><span class="tag '+(status==='ok'?'':'neutral')+'">'+delta+'</span></div>'+
        bar(a,'A')+bar(b,'B')+'</section>';
    }).join('')+'</div>';
  }
  function conclusions(pairs,p){
    const bullets=[];
    for(const {mode,a,b,status} of pairs){
      if(status!=='ok')continue;
      const api=value(b,'load')-value(a,'load'),shift=value(b,'setup')-value(a,'setup');
      let body=api===0?'Le volume en charge est identique.':'Le volume en charge varie de '+fmt(api)+' octets ('+diff('load',value(a,'load'),value(b,'load'))+').';
      if(a.handshakes===b.handshakes&&a.handshakes===a.ok)body+=' Les '+fmt(a.handshakes)+' négociations par profil représentent un écart moyen de '+fmt(api/a.ok,1)+' octets par échange, réponses comprises.';
      else if(a.handshakes===0&&b.handshakes===0)body+=' Aucune négociation en charge. La préparation varie de '+fmt(shift)+' octets.';
      else body+=' Négociations en charge · '+a.handshakes+' en A, '+b.handshakes+' en B. Vérifie la réutilisation des connexions.';
      if(mode==='storm')body+=' La latence p95 passe de '+fmt(a.p95,2)+' à '+fmt(b.p95,2)+' ms pour la vague, avec un écho par client.';
      bullets.push('<li><b>'+modes[mode]+'</b> · '+body+'</li>');
    }
    const invalid=pairs.filter(r=>r.status==='invalid').map(r=>modes[r.mode]);
    const pending=pairs.filter(r=>r.status==='pending').map(r=>modes[r.mode]);
    const first=pairs.find(r=>r.status==='ok');
    return '<h2>Ce qu’on peut en conclure</h2>'+
      (pending.length?'<p>Paires incomplètes · '+pending.join(', ')+'.</p>':'')+
      (invalid.length?'<p class="info">Échecs, pertes ou paramètres non comparables · '+invalid.join(', ')+'. Ces paires sont exclues des conclusions.</p>':'')+
      (bullets.length?'<ul>'+bullets.join('')+'</ul>':'<p>Il faut deux mesures complètes et réussies d’un même scénario pour les comparer.</p>')+
      (first&&p.sso?'<p>Connexion SSO de la paire '+modes[first.mode]+' · '+size(value(first.a,'auth'))+' en A et '+size(value(first.b,'auth'))+' en B pour '+p.clients+' comptes. Cette phase est incluse dans « Session complète ».</p>':'')+
      '<p class="info">Octets TLS du générateur au premier service, aller et retour. Les autres liaisons sont configurées et participent au temps de réponse. Les compteurs excluent leurs octets ainsi que les en-têtes réseau. Une mesure de latence par profil reste indicative.</p>';
  }
  function renderReport(){
    const rows=groups.get(source.value);
    if(rows)tutorial.leaveExample();
    $('paired').hidden=!rows;$('example').hidden=!!rows;
    $('raw').disabled=!!rows&&!rows.length;
    $('replay').hidden=!rows;
    $('replay').disabled=state.busy||!rows?.some(r=>r.variant==='B');
    if(!rows){
      $('subtitle').textContent='API directe, sans proxy ni SSO · mesure locale avec deux chiffrements et huit profils.';
      return;
    }
    const pairs=campaign.pairs(rows),p=rows.find(r=>r.variant==='B')?.plan??(state.batch===source.value?state.activePlan:rows[0].plan);
    const metric=$('metric').value,passed=pairs.filter(r=>r.status==='ok').length;
    $('subtitle').textContent=label(p)+' · '+p.rate+' appels/s pendant '+p.seconds+' s · '+p.bytes+' octets · '+(p.cipher==='AES'?'AES-128-GCM':'ChaCha20-Poly1305');
    $('reportTitle').textContent=passed+' / 4 paires validées'+(state.busy&&source.value===state.batch?' · en cours':'');
    $('reportPlan').textContent='A · X25519 + ECDSA  /  B · '+(rows.some(r=>r.variant==='B')||source.value===state.batch?
      names[p.profile&3]+' en entrée':'profil en attente')+'. Même profondeur de chaîne par liaison.';
    const links=topology.inspect(topology.nodes(p)).edges.filter(e=>e[2]);
    const details=links.map(([from,to,key])=>{
      const id=topology.link(p,key);
      return '<li>'+topology.catalog[from][0]+' → '+topology.catalog[to][0]+' · '+names[id&3]+(id&4?' avec intermédiaire':'')+'</li>';
    }).join('');
    $('pairChart').innerHTML=chart(pairs,metric)+'<p class="sub">Même échelle sur les quatre graphiques. Reconnexion lance une vague de '+p.clients+' clients. Les trois autres scénarios proposent chacun '+fmt(p.rate*p.seconds)+' appels.</p>'+
      (rows.some(r=>r.variant==='B')?'<details><summary>Profils B par liaison</summary><ul>'+details+'</ul></details>':'');
    $('findings').innerHTML=conclusions(pairs,p);
    $('pairTable').innerHTML='<div class="cardTop"><h2>Détail des phases</h2><span class="sub">p95 · 95 % des échos réussis sous cette latence</span></div>'+
      table(['Trafic','Profil','Échos','Pertes + erreurs','SSO','Préparation','API','Cumul','Négociations API','p95'],
      pairs.flatMap(pair=>[pair.a,pair.b].filter(Boolean).map(r=>[modes[pair.mode],r.variant,r.ok+' / '+r.offered,r.errors+r.dropped,
        size(value(r,'auth')),size(r.setupBytes),size(value(r,'load')),size(value(r,'total')),r.handshakes,fmt(r.p95,2)+' ms'])));
  }
  $('reports').onchange=renderReport;
  $('metric').onchange=renderReport;
  $('raw').onclick=()=>{
    const rows=groups.get(source.value);
    if(!rows)return save('example.json',archive);
    save('tls-ab.json',rows.toReversed());
  };
  $('replay').onclick=()=>{
    const b=groups.get(source.value)?.find(r=>r.variant==='B');
    if(!b||state.busy)return;
    choose(b.plan);target=b.target;render();tab('lab');
  };
  $('printReport').onclick=()=>window.print();
  return {refresh};
})();
