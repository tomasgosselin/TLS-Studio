'use strict';
function teach(){
  let mutual=true,current=0;
  const draw=()=>{
    const steps=[
      [true,'ClientHello','Proposer un canal','Le client envoie les versions, les suites de chiffrement et ses contributions à l’échange de clés. Un échange hybride utilise notamment une clé d’encapsulation ML-KEM.'],
      [false,'ServerHello','Construire le secret','Le serveur choisit les paramètres et renvoie sa contribution. Les deux côtés dérivent alors les clés qui protègent la suite de la négociation.'],
      ...(mutual?[[false,'CertificateRequest','Demander une identité au client','Après ses extensions chiffrées, le serveur demande un certificat au client et indique les algorithmes de signature qu’il accepte. Dans le labo, le certificat client est obligatoire.']]:[]),
      [false,'Certificat et preuve du serveur','Vérifier le serveur','Le serveur présente sa chaîne de certificats et signe une preuve liée au condensé des messages de la négociation. Le client vérifie cette signature et la confiance accordée à la chaîne.'],
      [false,'Finished du serveur','Détecter une modification','Le serveur authentifie les messages négociés avec une clé dérivée du secret partagé. Le client contrôle cette preuve avant de poursuivre.'],
      ...(mutual?[[true,'Certificat et preuve du client','Vérifier le client','Le client présente sa propre chaîne et prouve la possession de sa clé privée en signant. Le serveur vérifie la chaîne, l’usage du certificat et cette preuve.']]:[]),
      [true,'Finished du client','Terminer la négociation','Le client confirme à son tour les messages négociés. Les deux participants peuvent utiliser leurs clés de trafic applicatif.'],
      [true,'Données HTTPS','Réutiliser le canal','Le client peut envoyer un appel REST. Avec keep-alive ou WebSocket, plusieurs échanges partagent ce canal. Le certificat ne voyage donc pas avec chaque message.']
    ];
    $('oneWay').setAttribute('aria-pressed',String(!mutual));$('twoWay').setAttribute('aria-pressed',String(mutual));
    tutorial.updateLesson(mutual);
    $('oneWay').classList.toggle('active',!mutual);$('twoWay').classList.toggle('active',mutual);
    $('steps').innerHTML=steps.map(([out,title],i)=>'<button data-lesson="'+i+'" aria-pressed="'+(i===current)+'" class="'+(i===current?'active':'')+'">'+
      '<span>'+(out?'':'←')+'</span>'+title+'<span>'+(out?'→':'')+'</span></button>').join('');
    for(const b of all('[data-lesson]'))b.onclick=()=>{current=+b.dataset.lesson;draw();$('steps').children[current].focus();};
    const [out,,heading,body]=steps[current];
    $('lessonDetail').innerHTML='<span class="tag">'+(current+1)+' / '+steps.length+' · '+(out?'Client → Serveur':'Serveur → Client')+'</span><h2>'+heading+'</h2><p>'+body+'</p>';
    $('stepPrev').disabled=!current;
    $('stepNext').textContent=current===steps.length-1?'Recommencer':'Suite →';
    $('stepNext').onclick=()=>{current=(current+1)%steps.length;draw();};
  };
  $('stepPrev').onclick=()=>{current--;draw();};
  $('oneWay').onclick=()=>{mutual=false;current=0;draw();};
  $('twoWay').onclick=()=>{mutual=true;current=0;draw();};
  $('guideCompare').onclick=()=>{
    reportView.refresh('example');$('phase').value='load';$('cmode').value='fresh';$('ccipher').value='AES';$('cdepth').value='0';compare();tab('compare');
  };
  const lookup=(mode,profile)=>volume(archive.results.find(r=>r.plan.mode===mode&&r.plan.cipher==='AES'&&r.plan.profile===profile));
  $('lessonMetric').textContent='Exemple réel · Sur une API directe, '+archive.settings.rate*archive.settings.seconds+' appels en REST pur ont utilisé '+size(lookup('fresh',0))+' en classique et '+size(lookup('fresh',3))+' en hybride avec ML-DSA. Sur des WebSockets déjà ouverts, les mêmes échos ont utilisé '+size(lookup('ws',0))+' et '+size(lookup('ws',3))+'. Les ouvertures sont comptées dans la préparation.';
  draw();
  return {
    snapshot:()=>({mutual,current}),
    show(selection){
      mutual=selection.mutual;
      current=selection.current;
      draw();
    }
  };
}
