'use strict';
function teach(){
  let mutual=true,current=0;
  const draw=()=>{
    const steps=[
      [true,'ClientHello',t('handshake.hello.title'),t('handshake.hello.body')],
      [false,'ServerHello',t('handshake.reply.title'),t('handshake.reply.body')],
      ...(mutual?[[false,'CertificateRequest',t('handshake.request.title'),t('handshake.request.body')]]:[]),
      [false,t('handshake.serverProof.label'),t('handshake.serverProof.title'),t('handshake.serverProof.body')],
      [false,t('handshake.serverDone.label'),t('handshake.serverDone.title'),t('handshake.serverDone.body')],
      ...(mutual?[[true,t('handshake.clientProof.label'),t('handshake.clientProof.title'),t('handshake.clientProof.body')]]:[]),
      [true,t('handshake.clientDone.label'),t('handshake.clientDone.title'),t('handshake.clientDone.body')],
      [true,t('handshake.data.label'),t('handshake.data.title'),t('handshake.data.body')]
    ];
    $('oneWay').setAttribute('aria-pressed',String(!mutual));$('twoWay').setAttribute('aria-pressed',String(mutual));
    tutorial.updateLesson(mutual);
    $('oneWay').classList.toggle('active',!mutual);$('twoWay').classList.toggle('active',mutual);
    $('steps').innerHTML=steps.map(([out,title],i)=>'<button data-lesson="'+i+'" aria-pressed="'+(i===current)+'" class="'+(i===current?'active':'')+'">'+
      '<span>'+(out?'':'←')+'</span>'+escapeHTML(title)+'<span>'+(out?'→':'')+'</span></button>').join('');
    for(const b of all('[data-lesson]'))b.onclick=()=>{current=+b.dataset.lesson;draw();$('steps').children[current].focus();};
    const [out,,heading,body]=steps[current];
    $('lessonDetail').innerHTML='<span class="tag">'+(current+1)+' / '+steps.length+' · '+(out?h('learn.toServer'):h('learn.toClient'))+'</span><h2>'+escapeHTML(heading)+'</h2><p>'+escapeHTML(body)+'</p>';
    $('stepPrev').disabled=!current;
    $('stepNext').textContent=current===steps.length-1?t('learn.again'):t('learn.next');
    $('stepNext').onclick=()=>{current=(current+1)%steps.length;draw();};
  };
  $('stepPrev').onclick=()=>{current--;draw();};
  $('oneWay').onclick=()=>{mutual=false;current=0;draw();};
  $('twoWay').onclick=()=>{mutual=true;current=0;draw();};
  $('guideCompare').onclick=()=>{
    reportView.refresh('example');$('phase').value='load';$('cmode').value='fresh';$('ccipher').value='AES';$('cdepth').value='0';compare();tab('compare');
  };
  const lookup=(mode,profile)=>volume(archive.results.find(r=>r.plan.mode===mode&&r.plan.cipher==='AES'&&r.plan.profile===profile));
  function refreshLanguage(){
    $('lessonMetric').textContent=t('learn.metric',{calls:fmt(archive.settings.rate*archive.settings.seconds),
      freshA:size(lookup('fresh',0)),freshB:size(lookup('fresh',3)),wsA:size(lookup('ws',0)),wsB:size(lookup('ws',3))});
    draw();
  }
  refreshLanguage();
  return {
    refreshLanguage,
    snapshot:()=>({mutual,current}),
    show(selection){
      mutual=selection.mutual;
      current=selection.current;
      draw();
    }
  };
}
