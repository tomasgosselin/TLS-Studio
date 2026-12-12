'use strict';

function demoAdvice(rows,phase,value){
  const [a,k,s,b]=rows;
  if(phase==='auth')return '<p>'+h('sample.sso')+'</p>';
  const diff=value(b)-value(a);
  const scope={load:'report.calls',total:'metric.total',setup:'metric.setup'}[phase];
  const note=h(diff===0?'sample.equal':'sample.diff',{bytes:fmt(diff),percent:pct(value(b),value(a))});
  return '<p><b>'+h(scope)+'</b> · '+note+' '+h(a.handshakes?'sample.handshakes':'sample.open',{count:fmt(a.handshakes)})+'</p>'+
    '<p>'+h('sample.split',{keys:fmt(value(k)-value(a)),signatures:fmt(value(s)-value(a))})+'</p>';
}
const reportView=(()=>{
  let groups=new Map();
  const source=$('reports');
  const label=p=>routeName(p)+' · '+t('report.clients',{count:fmt(p.clients)});
  const unit=(metric,n)=>metric==='p95'?fmt(n,2)+' ms':metric==='handshakes'?fmt(n):size(n);
  const diff=(metric,a,b)=>a===b?t('report.equal'):a===0?'+'+unit(metric,b):pct(b,a);
  const value=campaign.bytes;
  function refresh(preferred){
    groups=campaign.groups(state.history);
    if(state.busy&&state.campaign&&!groups.has(state.batch))groups=new Map([[state.batch,[]],...groups]);
    const items=[...groups].map(([key,rows])=>{
      const when=rows.length?new Date(rows.at(-1).date).toLocaleString(i18n.locale,{dateStyle:'short',timeStyle:'medium'}):t('report.running');
      return [key,when+' · '+label(rows[0]?.plan??state.activePlan)+' · '+rows.length+'/8'];
    });
    const wanted=preferred||source.value;
    items.push(['example',t('report.public')]);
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
      const delta=status==='ok'?diff(metric,value(a,metric),value(b,metric)):t(status==='pending'?'report.pending':'report.unusable');
      return '<section class="pair"><div class="line"><strong>'+escapeHTML(modes[mode])+'</strong><span class="tag '+(status==='ok'?'':'neutral')+'">'+escapeHTML(delta)+'</span></div>'+
        bar(a,'A')+bar(b,'B')+'</section>';
    }).join('')+'</div>';
  }
  function conclusions(pairs,p){
    const bullets=[];
    for(const {mode,a,b,status} of pairs){
      if(status!=='ok')continue;
      const api=value(b,'load')-value(a,'load'),shift=value(b,'setup')-value(a,'setup');
      let body=h(api===0?'report.same':'report.change',{bytes:fmt(api),percent:diff('load',value(a,'load'),value(b,'load'))});
      if(a.handshakes===b.handshakes&&a.handshakes===a.ok)body+=' '+h('report.mean',{count:fmt(a.handshakes),bytes:fmt(api/a.ok,1)});
      else if(a.handshakes===0&&b.handshakes===0)body+=' '+h('report.none',{bytes:fmt(shift)});
      else body+=' '+h('report.reuse',{a:fmt(a.handshakes),b:fmt(b.handshakes)});
      if(mode==='storm')body+=' '+h('report.burst',{a:fmt(a.p95,2),b:fmt(b.p95,2)});
      bullets.push('<li><b>'+escapeHTML(modes[mode])+'</b> · '+body+'</li>');
    }
    const invalid=pairs.filter(r=>r.status==='invalid').map(r=>modes[r.mode]);
    const pending=pairs.filter(r=>r.status==='pending').map(r=>modes[r.mode]);
    const first=pairs.find(r=>r.status==='ok');
    return '<h2>'+h('report.conclusions')+'</h2>'+
      (pending.length?'<p>'+h('report.partial',{list:pending.join(', ')})+'</p>':'')+
      (invalid.length?'<p class="info">'+h('report.invalid',{list:invalid.join(', ')})+'</p>':'')+
      (bullets.length?'<ul>'+bullets.join('')+'</ul>':'<p>'+h('report.needPair')+'</p>')+
      (first&&p.sso?'<p>'+h('report.sso',{mode:modes[first.mode],a:size(value(first.a,'auth')),b:size(value(first.b,'auth')),count:fmt(p.clients)})+'</p>':'')+
      '<p class="info">'+h('report.scope')+'</p>';
  }
  function renderReport(){
    const rows=groups.get(source.value);
    if(rows)tutorial.leaveExample();
    $('paired').hidden=!rows;$('example').hidden=!!rows;
    $('raw').disabled=!!rows&&!rows.length;
    $('replay').hidden=!rows;
    $('replay').disabled=state.busy||!rows?.some(r=>r.variant==='B');
    if(!rows){
      $('subtitle').textContent=t('report.demo');
      return;
    }
    const pairs=campaign.pairs(rows),p=rows.find(r=>r.variant==='B')?.plan??(state.batch===source.value?state.activePlan:rows[0].plan);
    const metric=$('metric').value,passed=pairs.filter(r=>r.status==='ok').length;
    $('subtitle').textContent=label(p)+' · '+t('report.settings',{rate:fmt(p.rate),seconds:fmt(p.seconds),bytes:fmt(p.bytes)})+' · '+(p.cipher==='AES'?'AES-128-GCM':'ChaCha20-Poly1305');
    $('reportTitle').textContent=t('report.passed',{count:passed})+(state.busy&&source.value===state.batch?' · '+t('report.running'):'');
    const profile=rows.some(r=>r.variant==='B')||source.value===state.batch?t('report.entry',{profile:names[p.profile&3]}):t('report.wait');
    $('reportPlan').textContent=t('report.profile',{profile});
    const links=topology.inspect(topology.nodes(p)).edges.filter(e=>e[2]);
    const details=links.map(([from,to,key])=>{
      const id=topology.link(p,key);
      return '<li>'+escapeHTML(topology.catalog[from][0]+' → '+topology.catalog[to][0]+' · '+names[id&3])+(id&4?' · '+h('chain.intermediate'):'')+'</li>';
    }).join('');
    const expanded=$('pairChart').querySelector('details')?.open;
    $('pairChart').innerHTML=chart(pairs,metric)+'<p class="sub">'+h('report.chart',{clients:fmt(p.clients),calls:fmt(p.rate*p.seconds)})+'</p>'+
      (rows.some(r=>r.variant==='B')?'<details '+(expanded?'open':'')+'><summary>'+h('report.links')+'</summary><ul>'+details+'</ul></details>':'');
    $('findings').innerHTML=conclusions(pairs,p);
    $('pairTable').innerHTML='<div class="cardTop"><h2>'+h('sample.details')+'</h2><span class="sub">'+h('report.p95')+'</span></div>'+
      table([h('traffic'),h('sample.profile'),h('history.echo'),h('live.errors'),'SSO',h('metric.setup'),'API',h('sample.total'),h('report.handshakes'),'p95'],
      pairs.flatMap(pair=>[pair.a,pair.b].filter(Boolean).map(r=>[escapeHTML(modes[pair.mode]),r.variant,fmt(r.ok)+' / '+fmt(r.offered),fmt(r.errors+r.dropped),
        size(value(r,'auth')),size(r.setupBytes),size(value(r,'load')),size(value(r,'total')),fmt(r.handshakes),fmt(r.p95,2)+' ms'])));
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
