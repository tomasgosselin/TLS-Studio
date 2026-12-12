'use strict';

// The walk-through only operates on the views. It never submits a job or replaces a plan.
const tutorial=(()=>{
  const chapters=[
    {
      tab:'lab',focus:'.diagram',
      get name(){return t('tour.path.name');},
      get title(){return t('tour.path.title');},
      get copy(){return t('tour.path.copy');},
      get glossary(){return t('tour.path.glossary');}
    },
    {
      tab:'learn',focus:'.lesson',
      get name(){return t('tour.identity.name');},
      get title(){return t('tour.identity.title');},
      get copy(){return t('tour.identity.copy');},
      get glossary(){return t('tour.identity.glossary');}
    },
    {
      tab:'compare',focus:'#example > .card',
      get name(){return t('tour.connections.name');},
      get title(){return t('tour.connections.title');},
      get copy(){return t('tour.connections.copy');},
      get glossary(){return t('tour.connections.glossary');}
    },
    {
      tab:'compare',focus:'#example > .card',
      get name(){return t('tour.measure.name');},
      get title(){return t('tour.measure.title');},
      get copy(){return t('tour.measure.copy');},
      get glossary(){return t('tour.measure.glossary');}
    },
    {
      tab:'capacity',focus:'#projection',
      get name(){return t('tour.network.name');},
      get title(){return t('tour.network.title');},
      get copy(){return t('tour.network.copy');},
      get glossary(){return t('tour.network.glossary');}
    },
    {
      tab:'lab',focus:'#suite',
      get name(){return t('tour.run.name');},
      get title(){return t('tour.run.title');},
      get copy(){return t('tour.run.copy');},
      get glossary(){return t('tour.run.glossary');}
    }
  ];
  const storageKey='tls-studio-tutorial-v1';
  let active=false,step=0,lesson,restore,selectedNode,routeKey,answer;
  const here=()=>chapters[step];
  const at=n=>active&&step===n;
  const feedback=text=>{$('tourFeedback').textContent=text;};
  function remember(){
    try{sessionStorage.setItem(storageKey,JSON.stringify({active,step}));}catch{}
  }
  function controls(items,action){
    const box=$('tourControls');
    box.replaceChildren(...items.map(([id,label,glyph])=>{
      const b=document.createElement('button');
      b.dataset.choice=id;
      if(glyph)b.innerHTML=icon(glyph,16);
      b.append(label);
      b.onclick=()=>action(id);
      return b;
    }));
  }
  function mark(id){
    for(const b of all('#tourControls button')){
      const on=b.dataset.choice===id;
      b.classList.toggle('active',on);
      b.setAttribute('aria-pressed',String(on));
    }
  }
  function bars(items,format){
    const max=Math.max(0,...items.map(([,n])=>n));
    $('tourBars').hidden=false;
    $('tourBars').innerHTML=items.map(([name,value],i)=>
      '<div><span>'+escapeHTML(name)+'</span><div class="track"><div class="'+(i?'':'base')+'" style="width:'+
      (max?100*value/max:0)+'%"></div></div><b>'+format(value)+'</b></div>').join('');
  }
  function showNode(){
    if(at(0)||document.querySelector('.tourNode')){
      for(const node of all('#map [data-node]'))node.classList.toggle('tourNode',at(0)&&node.dataset.node===selectedNode);
    }
  }
  function updateLab(){
    if(at(5)){
      if(state.busy)return feedback(t('tour.busy'));
      if(!editor.ready())return feedback(t('tour.incomplete'));
      if($('suite').disabled)return feedback(t('tour.portable'));
      const scope={native:t('tour.native'),docker:t('tour.docker'),ssh:t('tour.ssh'),reference:t('tour.external')};
      feedback(t('tour.plan',{target:scope[target]||t('tour.target'),clients:fmt(plan.clients),calls:fmt(plan.rate*plan.seconds)}));
      return;
    }
    if(!at(0))return;
    const {route,issues}=editor.analysis();
    const key=route.join('/')+issues.length+plan.entry;
    if(routeKey===key)return showNode();
    routeKey=key;
    if(issues.length||plan.entry==='reference'){
      selectedNode=null;
      showNode();
      controls([['learn',t('tour.discover'),'book']],()=>go(1));
      return feedback(issues.length?t('tour.missing'):t('tour.outside'));
    }
    const select=id=>{
      selectedNode=id;
      mark(id);
      showNode();
      const roles={
        client:t('tour.client'),
        api:t('tour.api'),
        oauth:t('tour.oauth'),
        kong:plan.sso?t('tour.verify'):t('tour.gateway')
      };
      feedback(roles[id]||t('tour.proxy'));
    };
    controls(route.map(id=>[id,topology.catalog[id][0],topology.catalog[id][2]]),select);
    select(route.includes(selectedNode)?selectedNode:route[0]);
  }
  function updateLesson(mutual){
    if(!at(1))return;
    mark(mutual?'two':'one');
    feedback(mutual?t('tour.both'):t('tour.server'));
  }
  function updateExample(rows){
    if(!at(2)&&!at(3))return;
    const a=rows[0],b=rows[3];
    if(!a||!b)return feedback(t('tour.choose'));
    const metric=$('phase').value;
    bars([[t('profile.classic'),campaign.bytes(a,metric)],[t('profile.both'),campaign.bytes(b,metric)]],size);
    const phase=$('phase').selectedOptions[0].text;
    if(at(2)){
      mark(a.plan.mode);
      const note=a.handshakes===0?t('tour.opened'):t('tour.opens',{count:fmt(a.handshakes)})+(a.plan.mode==='storm'?' '+t('tour.burst'):'');
      feedback(t('tour.volume',{phase,calls:fmt(a.ok),note}));
      return;
    }
    mark(a.plan.mode==='keep'&&metric===answer?answer:null);
    if(a.plan.mode!=='keep'||answer!==metric){
      feedback(t('tour.pick',{phase}));
    }else if(metric==='setup'){
      feedback(t('tour.correct',{count:fmt(a.plan.clients),extra:size(campaign.bytes(b,metric)-campaign.bytes(a,metric))}));
    }else if(metric==='load'){
      feedback(t('tour.trySetup'));
    }
  }
  function updateCapacity(data){
    if(!at(4))return;
    mark($('window').value);
    $('tourBars').hidden=true;
    if(!data)return feedback(t('tour.checkFields'));
    const {sessions,tx,rx,seconds}=data;
    if(!sessions)return feedback(t('tour.none'));
    const peak=Math.max(tx.mbps,rx.mbps);
    const burst=peak*seconds;
    bars([[t('tour.overMinute'),burst/60],[t('tour.overSecond'),burst]],n=>'+'+fmt(n,4)+' Mbit/s');
    feedback(t('tour.load',{count:fmt(sessions),seconds:fmt(seconds),rate:fmt(peak,4)}));
  }
  function prepare(refresh=false){
    switch(step){
      case 0:
        routeKey=null;
        updateLab();
        break;
      case 1:{
        const prior=lesson.snapshot();
        if(!refresh)restore=()=>lesson.show(prior);
        const change=choice=>lesson.show({mutual:choice==='two',current:2});
        controls([['one',t('learn.serverOnly'),'lock'],['two','mTLS','lock']],change);
        if(refresh)updateLesson(prior.mutual);
        else change('one');
        break;
      }
      case 2:
      case 3:{
        if(!refresh){
          const source=$('reports').value;
          const prior=['cmode','phase','ccipher','cdepth'].map(id=>[id,$(id).value]);
          restore=()=>{
            for(const [id,value] of prior)$(id).value=value;
            compare();
            if($('reports').value==='example')reportView.refresh(source);
          };
          reportView.refresh('example');
          $('ccipher').value='AES';
          $('cdepth').value='0';
          $('phase').value='load';
          $('cmode').value=step===2?'fresh':'keep';
          answer=null;
        }
        if(step===2)controls(Object.entries(modes),id=>{
          $('cmode').value=id;
          $('phase').value='load';
          compare();
        });
        else controls([['load',t('tour.calls')],['setup',t('tour.opening')]],id=>{
          answer=id;
          $('cmode').value='keep';
          $('phase').value=id;
          compare();
        });
        compare();
        break;
      }
      case 4:{
        const previous=$('window').value;
        if(!refresh)restore=()=>{$('window').value=previous;capacity();};
        controls([['60',t('tour.minute')],['1',t('tour.second'),'bolt']],id=>{
          $('window').value=id;
          capacity();
        });
        capacity();
        break;
      }
      case 5:
        controls([['install',t('setup.title'),'sliders'],['again',t('tour.restart'),'reload']],id=>{
          if(id==='again')go(0);
          else $('guide').click();
        });
        updateLab();
        break;
    }
  }
  function leave(){
    active=false;
    document.querySelector('.tourTarget')?.classList.remove('tourTarget');
    showNode();
    restore?.();
    restore=null;
  }
  function pause(){
    if(!active)return;
    leave();
    $('tutorialSwitch').checked=false;
    $('tutorial').hidden=true;
    remember();
  }
  function reset(){
    pause();
    step=0;
    try{sessionStorage.removeItem(storageKey);}catch{}
  }
  function drawChapter(){
    const chapter=here();
    $('tutorialSwitch').checked=true;
    $('tutorial').hidden=false;
    $('tourBars').hidden=true;
    $('tourCount').textContent=(step+1)+' / '+chapters.length;
    $('tourTitle').textContent=chapter.title;
    $('tourCopy').textContent=chapter.copy;
    $('tourGlossary').querySelector('p').textContent=chapter.glossary;
    $('tourPrev').disabled=!step;
    $('tourNext').textContent=step===chapters.length-1?t('tour.finish'):t('tour.next');
    all('#tourChapters button').forEach((b,n)=>{
      b.textContent=chapters[n].name;
      if(n===step)b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    });
  }
  function refreshLanguage(){
    if(!active)return;
    drawChapter();
    prepare(true);
  }
  function go(index){
    leave();
    step=index;
    const chapter=here();
    $('tourGlossary').open=false;
    drawChapter();
    tab(chapter.tab);
    active=true;
    prepare();
    document.querySelector(chapter.focus).classList.add('tourTarget');
    $('tourTitle').focus({preventScroll:true});
    remember();
  }
  function start(){
    history.replaceState(null,'','#lab');
    go(0);
  }
  function init(lessonView){
    lesson=lessonView;
    const toggle=$('tutorialSwitch');
    toggle.disabled=false;
    toggle.checked=false;
    toggle.onchange=()=>toggle.checked?go(step):pause();
    $('tourChapters').replaceChildren(...chapters.map(({name},i)=>{
      const li=document.createElement('li'),b=document.createElement('button');
      b.textContent=name;
      b.onclick=()=>go(i);
      li.append(b);
      return li;
    }));
    $('tourNext').onclick=()=>{
      if(step<chapters.length-1)return go(step+1);
      reset();
      ($('suite').disabled?toggle:$('suite')).focus();
    };
    $('tourPrev').onclick=()=>{if(step)go(step-1);};
    $('tourPause').onclick=()=>{pause();toggle.focus();};
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&active&&!$('modal').open)$('tourPause').click();
    });
    const hash=location.hash.slice(1);
    if(['didacticiel','tour'].includes(hash))return start();
    let saved;
    try{saved=JSON.parse(sessionStorage.getItem(storageKey));}catch{}
    if(Number.isInteger(saved?.step)&&chapters[saved.step]){
      step=saved.step;
      if(saved.active&&hash===here().tab&&!state.busy)return go(step);
    }
    tab(['learn','compare','capacity'].includes(hash)?hash:'lab');
  }
  return {init,start,pause,reset,refreshLanguage,updateLab,showNode,updateLesson,updateExample,updateCapacity,
    beforeTab(name){if(active&&name!==here().tab)pause();},
    leaveExample(){if(at(2)||at(3))pause();}};
})();
