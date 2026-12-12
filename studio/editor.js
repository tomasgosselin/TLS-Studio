'use strict';
const editor=(()=>{
  const {catalog,presets,nodes,inspect,proxies,stores}=topology;
  const groups=[['Trafic et proxys',['client',...proxies]],['Accès et sessions',['oauth','keycloak','kong',...stores]],['Application et données',['front','api','sqlite']]];
  let ids=[],undo=[],model='local',drag=null;
  const ref=()=>plan.entry==='reference';
  const analysis=()=>inspect(ids);
  const ready=()=>ref()||!analysis().issues.length;
  const snapshot=()=>structuredClone({ids,plan,target,model,link});
  function remember(){
    if(!plan)return;
    undo.push(snapshot());
    if(undo.length>24)undo.shift();
  }
  function detect(){
    if(ref())return 'reference';
    return Object.keys(presets).find(k=>presets[k].length===ids.length&&presets[k].every(id=>ids.includes(id)))||'custom';
  }
  function load(next){
    ids=nodes(next);
    model=detect();
    link=ref()||next.entry==='direct'||(!next.profiles&&next.profile===next.upstream)?'all':'profile';
  }
  function commit(list,layout,reset=false){
    ids=[...new Set(list)];
    const {config,edges}=analysis();
    const keys=edges.map(e=>e[2]).filter(k=>k&&k!=='profile');
    const profiles=Object.fromEntries(Object.entries(plan.profiles||{}).filter(([k])=>keys.includes(k)));
    const {sessionStore:previousStore,...base}=plan;
    plan={...base,...config};
    delete plan.layout;delete plan.profiles;
    if(layout)plan.layout=Object.fromEntries(Object.entries(layout).filter(([k])=>ids.includes(k)));
    if(!reset&&Object.keys(profiles).length)plan.profiles=profiles;
    if(reset)plan.upstream=plan.profile;
    link=plan.profiles||plan.profile!==plan.upstream?'profile':'all';
    model=detect();zoom=1;
    render();
  }
  function preset(name){
    if(state.busy)return;
    remember();
    if(name==='reference'){
      choose({...state.defaults,entry:'reference',database:false,clients:100});
      checkRef();return;
    }
    if(!Object.hasOwn(presets,name))return;
    if(ref())plan={...state.defaults};
    const full=presets[name].includes('oauth');
    if(full)plan={...plan,clients:100,rate:100,seconds:5,bytes:64};
    if(target!=='ssh')target='native';
    commit(presets[name],null,true);
    if(full)$('ab').checked=false;
  }
  function toggle(id,pos){
    if(ref()||state.busy||!Object.hasOwn(catalog,id))return;
    remember();
    if(ids.includes(id)){
      commit(ids.filter(i=>i!==id),plan.layout);return;
    }
    const alternatives=[proxies,stores].find(group=>group.includes(id))||[];
    const list=ids.filter(i=>!alternatives.includes(i));
    const layout={...plan.layout};
    const replaced=ids.find(i=>alternatives.includes(i));
    if(replaced&&layout[replaced])layout[id]=layout[replaced];
    if(pos)layout[id]=pos;
    commit([...list,id],layout);
  }
  function complete(){
    const a=analysis();
    remember();
    commit([...ids.filter(k=>!(a.conflict&&k==='node')),...a.missing],null);
  }
  function chip(id,n=18){
    const c=catalog[id];
    return '<span class="chip tone'+c[3]+'">'+icon(c[2],n)+'</span>';
  }
  function palette(){
    $('palette').innerHTML=groups.map(([group,list])=>'<h3>'+group+'</h3>'+list.map(id=>{
      const added=ids.includes(id);
      return '<button class="part" draggable="'+(!added&&!ref()&&!state.busy)+'" data-part="'+id+'" title="'+catalog[id][1]+
        '" aria-label="'+(added?'Retirer ':'Ajouter ')+catalog[id][0]+'" '+(ref()||state.busy?'disabled':'')+'>'+chip(id)+
        '<span>'+catalog[id][0]+'</span><b class="'+(added?'added':'')+'">'+(added?'✓':'+')+'</b></button>';
    }).join('')).join('');
    for(const b of all('[data-part]')){
      b.onclick=()=>toggle(b.dataset.part);
      b.ondragstart=e=>{
        if(ids.includes(b.dataset.part)||ref()||state.busy){e.preventDefault();return;}
        e.dataTransfer.setData('application/x-studio-node',b.dataset.part);
        e.dataTransfer.effectAllowed='copy';
        $('canvas').classList.add('receiving');
      };
      b.ondragend=()=>$('canvas').classList.remove('receiving');
    }
    $('entry').value=model;
    $('undo').disabled=state.busy||!undo.length;
    $('clear').disabled=state.busy||!ids.length;
    $('arrange').disabled=state.busy||ref()||!ids.length;
    $('template').disabled=state.busy;
    const issues=analysis().issues;
    const info=$('validation');
    info.className=issues.length?'warning':'';
    info.innerHTML=ref()?'Banc existant · sélectionne un autre modèle pour modifier le plan.':
      issues.length?'<span>'+issues.join(' ')+'</span><button id="complete" class="text">Compléter</button>':
      '<span><b>✓</b> Plan compatible · '+ids.length+' composants</span><button id="route" class="text">Voir le trajet →</button>';
    if($('complete'))$('complete').onclick=complete;
    if($('route'))$('route').onclick=describe;
  }
  function describe(){
    const {route,edges}=analysis();
    modal('Trajet des requêtes','<p><b>'+route.map(k=>catalog[k][0]).join(' → ')+'</b></p>'+
      (plan.sso?'<p>La première visite passe par '+catalog[plan.entry][0]+' et OAuth2 Proxy. Le navigateur suit la redirection vers Keycloak et soumet le formulaire. OAuth2 Proxy échange le code avec PKCE et conserve les jetons dans '+catalog[plan.sessionStore??'redis'][0]+' via un socket Unix privé. Le navigateur présente ensuite son cookie.</p>':'')+
      (plan.gateway?'<p>'+ (plan.sso?'Kong vérifie la signature RS256, l’émetteur et l’expiration du jeton avant de joindre l’API.':'Kong assure le routage sans authentification OIDC. Ajoute OAuth2 Proxy pour la vérification des jetons.')+'</p>':'')+
      '<p><b>Profils des liaisons</b></p>'+edges.filter(e=>e[2]).map(([a,b,k])=>'<p>'+catalog[a][0]+' → '+catalog[b][0]+'<br><b>'+names[topology.link(plan,k)&3]+'</b></p>').join('')+
      '<p>Les compteurs de charge mesurent les octets TLS sur la première liaison. Le front et SQLite sont hébergés dans l’API.</p>');
  }

  // Positions are normalized so a plan can be reopened in a differently sized browser.
  function geometry(){
    const map=$('map'),w=map.clientWidth,h=map.clientHeight;
    const {route}=analysis();
    const narrow=w<460;
    const bw=Math.min(138,Math.max(86,(w-16)/(narrow?3:Math.max(3,route.length))-32));
    const bh=narrow?70:84;
    const slots={};
    const hasBelow=ids.length>route.length;
    if(narrow){
      const fallback=[[.17,.16],[.5,.16],[.83,.16],[.83,.5],[.5,.5],[.17,.5],[.17,.84],[.5,.84],[.83,.84]];
      [...route,...ids.filter(k=>!route.includes(k))].forEach((id,i)=>slots[id]=fallback[i]);
    } else {
      const count=route.length;
      const margin=(bw*.5+12)/Math.max(1,w);
      const gap=Math.min(.36,(1-2*margin)/Math.max(count-1,1));
      route.forEach((id,i)=>slots[id]=[.5+gap*(i-(count-1)/2),hasBelow ? .28 : .5]);
      const extras=['keycloak',...stores,'front','sqlite'].filter(k=>ids.includes(k));
      const start=extras.length===1 ? .7 : extras.length===2 ? .37 : extras.length===3 ? .23 : margin;
      extras.forEach((id,i)=>slots[id]=[start+(1-margin-start)*i/Math.max(1,extras.length-1),.78]);
    }
    const clamp=(n,d,size)=>Math.max(size/2+3,Math.min(d-size/2-3,n*d));
    for(const id of ids){
      const [x,y]=plan.layout?.[id]||slots[id];
      slots[id]=[clamp(x,w,bw),clamp(y,h,bh)];
    }
    return {w,h,bw,bh,slots};
  }
  function wires(g){
    let paths='',links='';
    for(const [a,b,key] of analysis().edges){
      const [x,y]=g.slots[a],[u,v]=g.slots[b];
      const horizontal=Math.abs(v-y)<g.bh&&Math.abs(u-x)/g.bw>Math.abs(v-y)/g.bh;
      const sx=horizontal?Math.sign(u-x)*g.bw/2:0,sy=horizontal?0:Math.sign(v-y)*g.bh/2;
      const X=x+sx,Y=y+sy,U=u-sx,V=v-sy;
      const mx=(X+U)/2,my=(Y+V)/2;
      const path='M'+X+' '+Y+' C'+(horizontal?mx:X)+' '+(horizontal?Y:my)+' '+(horizontal?mx:U)+' '+(horizontal?V:my)+' '+U+' '+V;
      const color=key?'#188d75':'#899da3';
      paths+='<path d="'+path+'" stroke="'+color+'" stroke-width="2" fill="none" '+(!key?'stroke-dasharray="4 4"':'')+'/>';
      if(state.busy&&key)paths+='<circle r="4" fill="#08795d"><animateMotion dur="1.25s" repeatCount="indefinite" path="'+path+'"/></circle>';
      if(!key)continue;
      const label=catalog[a][0]+' → '+catalog[b][0];
      links+='<button class="padlock '+(link===key?'on':'')+'" style="left:'+mx+'px;top:'+my+'px" data-edge="'+key+'" title="'+label+' · '+names[topology.link(plan,key)&3]+'" aria-label="Configurer '+label+'">'+icon('lock',13)+'</button>';
    }
    $('connections').innerHTML='<svg width="100%" height="100%">'+paths+'</svg>'+links;
    for(const b of all('[data-edge]'))b.onclick=()=>{
      if(state.busy)return;
      link=ref()||plan.entry==='direct'?'all':b.dataset.edge;
      render();$('group').focus();
    };
  }
  function coordinates(e){
    const bounds=$('scene').getBoundingClientRect();
    const clamp=n=>Math.min(1,Math.max(0,Math.round(n*1000)/1000));
    return [clamp((e.clientX-bounds.left)/bounds.width),clamp((e.clientY-bounds.top)/bounds.height)];
  }
  function draw(){
    if(!plan||$('lab').hidden||drag)return;
    const g=geometry();
    $('map').innerHTML='<div id="scene" style="transform:scale('+zoom+')"><div id="connections"></div>'+
      ids.map(id=>{
        const [x,y]=g.slots[id],c=catalog[id];
        return '<div class="tile" data-node="'+id+'" tabindex="0" role="group" aria-label="'+c[0]+
          '" style="width:'+g.bw+'px;height:'+g.bh+'px;left:'+x+'px;top:'+y+'px">'+chip(id,19)+
          '<strong>'+c[0]+'</strong>'+(g.bw>120&&g.bh>70?'<small>'+(id==='client'?plan.clients+' virtuels':c[1])+'</small>':'')+
          (ref()||state.busy?'':'<button class="remove" aria-label="Enlever '+c[0]+'">×</button>')+'</div>';
      }).join('')+(!ids.length?'<div class="empty">'+icon('blocks',34)+'<strong>Ton mini-lab commence ici</strong><span>Dépose un bloc ou clique sur + dans le catalogue.</span></div>':'')+'</div>';
    wires(g);
    $('fit').textContent=fmt(zoom*100)+' %';
    if(ref()||state.busy)return;
    for(const tile of all('[data-node]')){
      const id=tile.dataset.node;
      tile.querySelector('.remove').onclick=()=>toggle(id);
      tile.onkeydown=e=>{
        if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();toggle(id);return;}
        if(!e.key.startsWith('Arrow'))return;
        e.preventDefault();remember();
        const [x,y]=g.slots[id],clamp=n=>Math.max(0,Math.min(1,n));
        plan.layout={...plan.layout,[id]:[clamp((x+(e.key==='ArrowRight'?12:e.key==='ArrowLeft'?-12:0))/g.w),clamp((y+(e.key==='ArrowDown'?12:e.key==='ArrowUp'?-12:0))/g.h)]};
        draw();$('undo').disabled=false;
        document.querySelector('[data-node="'+id+'"]').focus();
      };
      tile.onpointerdown=e=>{
        if(e.button!==0||e.target.closest('button'))return;
        const [x,y]=coordinates(e);
        drag={id,dx:x-g.slots[id][0]/g.w,dy:y-g.slots[id][1]/g.h,moved:false};
        tile.setPointerCapture(e.pointerId);
        tile.classList.add('moving');
      };
      tile.onpointermove=e=>{
        if(!drag||drag.id!==id)return;
        if(!drag.moved){remember();drag.moved=true;}
        const [x,y]=coordinates(e),cap=n=>Math.min(1,Math.max(0,n));
        plan.layout={...plan.layout,[id]:[cap(x-drag.dx),cap(y-drag.dy)]};
        const now=geometry();
        tile.style.left=now.slots[id][0]+'px';tile.style.top=now.slots[id][1]+'px';
        wires(now);
      };
      tile.onlostpointercapture=()=>{drag=null;draw();$('undo').disabled=!undo.length;};
    }
  }
  function bind(){
    $('undo').onclick=()=>{
      if(!undo.length||state.busy)return;
      ({ids,plan,target,model,link}=undo.pop());
      render();
    };
    $('clear').onclick=()=>preset('empty');
    $('arrange').onclick=()=>{remember();delete plan.layout;zoom=1;render();};
    $('template').onclick=()=>preset('complete');
    $('entry').onchange=e=>preset(e.target.value);
    $('catalogHelp').onclick=()=>$('help').click();
    $('canvas').ondragover=e=>{if(e.dataTransfer.types.includes('application/x-studio-node'))e.preventDefault();};
    $('canvas').ondrop=e=>{
      e.preventDefault();
      const id=e.dataTransfer.getData('application/x-studio-node');
      $('canvas').classList.remove('receiving');
      if(!ids.includes(id))toggle(id,coordinates(e));
    };
  }
  return {clearUndo(){undo=[];},draw,bind,ready,analysis,load,palette,remember};
})();
