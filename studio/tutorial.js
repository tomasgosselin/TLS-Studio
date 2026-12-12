'use strict';

// The walk-through only operates on the views. It never submits a job or replaces a plan.
const tutorial=(()=>{
  const chapters=[
    {
      name:'Trajet',tab:'lab',focus:'.diagram',title:'Où va une requête ?',
      copy:'Le studio mesure le coût d’une connexion sécurisée. Ici, une application envoie un message et le service le lui renvoie. Sélectionne un élément du trajet pour découvrir son rôle.',
      glossary:'Le client envoie la demande. Une API est la porte d’entrée du service pour les logiciels. Un proxy reçoit la demande et la transmet au service suivant.'
    },
    {
      name:'Identité',tab:'learn',focus:'.lesson',title:'Qui doit prouver son identité ?',
      copy:'Avant le premier message, les deux côtés préparent une connexion chiffrée. Passe de TLS à mTLS et repère la demande de certificat qui apparaît dans le schéma.',
      glossary:'TLS protège les échanges. Un certificat relie une identité à une clé publique. Une signature prouve que le participant possède la clé privée correspondante. Le « m » de mTLS signifie mutuel.'
    },
    {
      name:'Connexions',tab:'compare',focus:'#example > .card',title:'Faut-il tout recommencer à chaque appel ?',
      copy:'Choisis comment envoyer les messages. Observe combien de fois il faut ouvrir un canal sécurisé. Ces mesures viennent de l’exemple intégré, sur une API directe.',
      glossary:'Dans cet exemple, REST pur rouvre une connexion à chaque appel. Keep-alive la réutilise. WebSocket garde un canal ouvert dans les deux sens. La reconnexion simule la réouverture de tous les canaux en même temps.'
    },
    {
      name:'Mesures',tab:'compare',focus:'#example > .card',title:'Où sont passés les octets supplémentaires ?',
      copy:'En keep-alive, les deux profils envoient le même volume pendant les appels. Pourtant, les certificats post-quantiques sont plus gros. Où se cache la différence ?',
      glossary:'Les méthodes post-quantiques visent à résister aux attaques de futurs ordinateurs quantiques. Le profil « Hybride + ML-DSA » change deux choses, la façon de créer le secret commun et les signatures qui prouvent les identités. Le chiffrement des messages reste le même.'
    },
    {
      name:'Réseau',tab:'capacity',focus:'#projection',title:'Une minute ou une seconde ?',
      copy:'Imagine que tous les clients reviennent après une coupure. Raccourcis la fenêtre sans changer leur nombre. Observe le débit supplémentaire que le lien devrait absorber.',
      glossary:'Les octets mesurent un volume. Le débit indique combien de bits passent chaque seconde. Un octet vaut huit bits. On étudie séparément chaque sens du lien et on ajoute le trafic déjà présent.'
    },
    {
      name:'Ton essai',tab:'lab',focus:'#suite',title:'À toi de mesurer',
      copy:'Le bouton « 4 scénarios A/B » rejoue les quatre trafics avec deux profils. Dans le rapport, compare « Trafic API » et « Session complète » pour retrouver le coût de l’ouverture.',
      glossary:'A utilise l’échange de clés et la signature classiques. B reprend les réglages de ton plan, ou le profil hybride avec ML-DSA si tous les liens sont classiques. Seuls les essais comparables et réussis permettent de conclure.'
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
      '<div><span>'+name+'</span><div class="track"><div class="'+(i?'':'base')+'" style="width:'+
      (max?100*value/max:0)+'%"></div></div><b>'+format(value)+'</b></div>').join('');
  }
  function showNode(){
    if(at(0)||document.querySelector('.tourNode')){
      for(const node of all('#map [data-node]'))node.classList.toggle('tourNode',at(0)&&node.dataset.node===selectedNode);
    }
  }
  function updateLab(){
    if(at(5)){
      if(state.busy)return feedback('Une mesure est en cours. Tu peux suivre son journal dans l’atelier.');
      if(!editor.ready())return feedback('Termine ton plan avec « Compléter » ou choisis le modèle « Découverte » pour un essai local.');
      if($('suite').disabled)return feedback('Vérifie ton installation ou choisis « Découverte » avec le déploiement local pour essayer sans Docker.');
      const scope={native:'Sur ce poste',docker:'Avec Docker',ssh:'Sur le serveur SSH',reference:'Sur la console externe'};
      feedback((scope[target]||'Sur la cible choisie')+' · '+fmt(plan.clients)+' clients, '+fmt(plan.rate*plan.seconds)+' appels par scénario, sauf la vague de '+fmt(plan.clients)+' reconnexions. Seul un clic dans l’atelier lance le test.');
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
      controls([['learn','Découvrir TLS','book']],()=>go(1));
      return feedback(issues.length?'Plan incomplet. Utilise « Compléter » dans l’atelier ou poursuis avec l’exemple intégré.':'La console externe gère le trajet. Tu peux poursuivre avec l’exemple intégré.');
    }
    const select=id=>{
      selectedNode=id;
      mark(id);
      showNode();
      const roles={
        client:'Le studio simule les clients. Il compte les octets envoyés et reçus sur le premier lien sécurisé.',
        api:'L’API répond au client. Les octets de chaque lien interne restent hors du compteur du premier lien.',
        oauth:'Ce proxy retrouve la session de l’utilisateur avec son cookie et transmet son jeton.',
        kong:plan.sso?'La passerelle vérifie le jeton avant de transmettre la demande à l’API.':'La passerelle dirige la demande vers l’API.'
      };
      feedback(roles[id]||'Le proxy reçoit la requête chiffrée et ouvre une liaison sécurisée distincte vers le service suivant.');
    };
    controls(route.map(id=>[id,topology.catalog[id][0],topology.catalog[id][2]]),select);
    select(route[0]);
  }
  function updateLesson(mutual){
    if(!at(1))return;
    mark(mutual?'two':'one');
    feedback(mutual?'Le serveur demande aussi une preuve au client. Cette preuve peut identifier un appareil ou une application.':'Dans cet exemple, seul le serveur présente un certificat. Le client vérifie à qui il parle.');
  }
  function updateExample(rows){
    if(!at(2)&&!at(3))return;
    const a=rows[0],b=rows[3];
    if(!a||!b)return feedback('Choisis un exemple complet pour comparer les deux profils.');
    const metric=$('phase').value;
    bars([['Classique',campaign.bytes(a,metric)],['Hybride + ML-DSA',campaign.bytes(b,metric)]],size);
    const phase=$('phase').selectedOptions[0].text;
    if(at(2)){
      mark(a.plan.mode);
      feedback(phase+' · '+fmt(a.ok)+' échanges. '+(a.handshakes===0?'Les canaux sont déjà ouverts pendant les appels.':
        fmt(a.handshakes)+' ouvertures pendant les appels.'+(a.plan.mode==='storm'?' Une seule vague, un échange par client.':'')));
      return;
    }
    mark(a.plan.mode==='keep'&&metric===answer?answer:null);
    if(a.plan.mode!=='keep'||answer!==metric){
      feedback(phase+' · Choisis une réponse pour isoler la phase correspondante en keep-alive.');
    }else if(metric==='setup'){
      feedback('Exact ! Pendant la préparation, les deux côtés échangent leurs certificats. Dans cet exemple, ouvrir les '+fmt(a.plan.clients)+' connexions ajoute '+size(campaign.bytes(b,metric)-campaign.bytes(a,metric))+' en hybride avec ML-DSA.');
    }else if(metric==='load'){
      feedback('Les appels seuls occupent le même volume dans cet exemple. Essaie l’ouverture.');
    }
  }
  function updateCapacity(data){
    if(!at(4))return;
    mark($('window').value);
    $('tourBars').hidden=true;
    if(!data)return feedback('Vérifie les champs du calculateur ci-dessous.');
    const {sessions,tx,rx,seconds}=data;
    if(!sessions)return feedback('Aucune ouverture prévue. Ajoute des clients et des ouvertures dans les hypothèses.');
    const peak=Math.max(tx.mbps,rx.mbps);
    const burst=peak*seconds;
    bars([['Sur 60 s',burst/60],['Sur 1 s',burst]],n=>'+'+fmt(n,4)+' Mbit/s');
    feedback(fmt(sessions)+' ouvertures en '+fmt(seconds)+' s · +'+fmt(peak,4)+' Mbit/s dans le sens le plus affecté. À volume égal, le débit requis sur 1 s est 60 fois celui requis sur 60 s.');
  }
  function prepare(){
    switch(step){
      case 0:
        routeKey=null;
        updateLab();
        break;
      case 1:{
        const prior=lesson.snapshot();
        restore=()=>lesson.show(prior);
        const change=choice=>lesson.show({mutual:choice==='two',current:2});
        controls([['one','TLS serveur','lock'],['two','mTLS','lock']],change);
        change('one');
        break;
      }
      case 2:
      case 3:{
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
        if(step===2)controls(Object.entries(modes),id=>{
          $('cmode').value=id;
          $('phase').value='load';
          compare();
        });
        else controls([['load','Dans les appels'],['setup','À l’ouverture']],id=>{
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
        restore=()=>{$('window').value=previous;capacity();};
        controls([['60','Sur une minute'],['1','En une seconde','bolt']],id=>{
          $('window').value=id;
          capacity();
        });
        capacity();
        break;
      }
      case 5:
        controls([['install','Vérifier mon installation','sliders'],['again','Revoir le parcours','reload']],id=>{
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
  function go(index){
    leave();
    step=index;
    const chapter=here();
    $('tutorialSwitch').checked=true;
    $('tutorial').hidden=false;
    $('tourBars').hidden=true;
    $('tourCount').textContent=(step+1)+' / '+chapters.length;
    $('tourTitle').textContent=chapter.title;
    $('tourCopy').textContent=chapter.copy;
    $('tourGlossary').open=false;
    $('tourGlossary').querySelector('p').textContent=chapter.glossary;
    $('tourPrev').disabled=!step;
    $('tourNext').textContent=step===chapters.length-1?'Terminer ✓':'Suivant →';
    all('#tourChapters button').forEach((b,n)=>{
      if(n===step)b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    });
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
    if(hash==='didacticiel')return start();
    let saved;
    try{saved=JSON.parse(sessionStorage.getItem(storageKey));}catch{}
    if(Number.isInteger(saved?.step)&&chapters[saved.step]){
      step=saved.step;
      if(saved.active&&hash===here().tab&&!state.busy)return go(step);
    }
    tab(['learn','compare','capacity'].includes(hash)?hash:'lab');
  }
  return {init,start,pause,reset,updateLab,showNode,updateLesson,updateExample,updateCapacity,
    beforeTab(name){if(active&&name!==here().tab)pause();},
    leaveExample(){if(at(2)||at(3))pause();}};
})();
