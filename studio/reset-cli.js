'use strict';
// Deliberately local. The HTTP controller cannot uninstall packages or remove images.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {spawnSync}=require('node:child_process');
const readline=require('node:readline/promises');
const {clean,instance,localDocker,docker}=require('./cleanup');
const {compose}=require('./project');
const linuxCache=process.argv.includes('--wsl');
const dry=process.argv.includes('--dry-run');
const cache=path.resolve(process.env.XDG_CACHE_HOME||path.join(os.homedir(),'.cache'),'tls-studio');
const app=linuxCache?path.join(cache,'mini-lab','studio'):__dirname;
const state=linuxCache?path.resolve(process.env.XDG_STATE_HOME||path.join(os.homedir(),'.local','state'),'tls-studio'):
  path.resolve(process.env.STUDIO_DATA||__dirname);
const history=path.join(state,'.runs.json');
const port=Number(process.env.STUDIO_PORT||(linuxCache?9191:9190));

function pinned(){
  const images=new Set();
  for(const entry of ['nginx','caddy','haproxy'])for(const sessionStore of ['redis','valkey']){
    const model=compose({entry,sessionStore,sso:true,gateway:true},18483);
    for(const s of Object.values(model.services))if(/^[a-z0-9./_-]+@sha256:[a-f0-9]{64}$/.test(s.image))images.add(s.image);
  }
  return [...images];
}
async function stop(){
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Port incorrect');
  const origin='http://127.0.0.1:'+port;
  let response;
  try{response=await fetch(origin+'/api/state',{redirect:'error',signal:AbortSignal.timeout(4000)});}
  catch(e){if(e.cause?.code==='ECONNREFUSED')return;throw e;}
  const s=await response.json();
  if(s.instance!==instance(history)||s.busy||s.boxed)throw Error('Autre instance ou mesure active. Arrête le studio avant de continuer.');
  const result=await fetch(origin+'/api/reset',{method:'POST',redirect:'error',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({scope:'full',confirm:'EFFACER',shutdown:true})});
  if(!result.ok)throw Error('Arrêt refusé par le studio.');
}
function removeRuntime(){
  if(!linuxCache){
    const modules=path.join(__dirname,'node_modules');
    if(fs.existsSync(path.join(modules,'ws','package.json'))&&fs.realpathSync(modules)===modules){
      fs.rmSync(modules,{recursive:true,force:true});
    }
    return;
  }
  if(!fs.existsSync(cache))return;
  if(fs.realpathSync(cache)!==cache||!fs.existsSync(path.join(app,'index.js'))||!fs.existsSync(path.join(app,'pki.js')))throw Error('Cache non reconnu. Fichiers conservés.');
  for(const name of fs.readdirSync(cache)){
    if(name!=='mini-lab'&&!/^node-v24\.24\.0-linux-(x64|arm64)$/.test(name))continue;
    const dir=path.join(cache,name);
    if(fs.realpathSync(dir)!==dir||fs.statSync(dir).uid!==process.getuid())throw Error('Cache lié ou non détenu. Nettoyage interrompu.');
    fs.rmSync(dir,{recursive:true,force:true});
  }
  for(const dir of [state,cache])if(fs.existsSync(dir)&&fs.realpathSync(dir)===dir&&!fs.readdirSync(dir).length)fs.rmdirSync(dir);
}
async function main(){
  console.log('TLS Studio · '+history);
  console.log('Réinitialisation du studio local, des essais et des fichiers temporaires reconnus.');
  console.log(linuxCache?'Cache privé du lanceur · '+cache:'Dépendances locales · '+path.join(app,'node_modules'));
  console.log('Le dépôt, les exports, les projets SSH et les images partagées sont à gérer séparément.');
  if(dry){console.log('Simulation · aucune suppression. Images de référence · '+pinned().length);return;}
  if(!process.stdin.isTTY)throw Error('Un terminal interactif est requis.');
  const rl=readline.createInterface({input:process.stdin,output:process.stdout});
  let uninstall=false;
  try{
    if(await rl.question('Taper EFFACER pour confirmer, sinon Entrée pour annuler · ')!=='EFFACER')return;
    await stop();
    const result=await clean(history,true,os.tmpdir(),app);
    if(result.remote.length)console.log('À vérifier sur le serveur SSH · '+result.remote.join(', '));
    let local=false;
    try{await localDocker();await docker('info','--format','{{.ServerVersion}}');local=true;}
    catch{console.log('Docker local indisponible. Moteur et images conservés.');}
    if(local){
      if(await rl.question('Retirer les références aux images du banc sans conteneur associé ? Taper IMAGES ou Entrée pour conserver · ')==='IMAGES'){
        for(const image of pinned()){
          let id;
          try{id=await docker('image','inspect','--format','{{.Id}}',image);}catch{continue;}
          if(await docker('ps','-aq','--filter','ancestor='+id)){console.log('Image utilisée, conservée · '+image);continue;}
          try{await docker('image','rm',image);console.log('Référence retirée · '+image);}
          catch{console.log('Référence conservée · '+image);}
        }
      }
      uninstall=await rl.question('Désinstaller aussi Docker Engine ? Taper DOCKER ou Entrée pour le garder · ')==='DOCKER';
    }
    removeRuntime();
    console.log('Nettoyage local terminé. Les préférences du navigateur se réinitialisent depuis le menu Remise à zéro.');
  }finally{rl.close();}
  if(uninstall){
    if(process.platform!=='linux'||!fs.existsSync('/etc/debian_version'))throw Error('Sur ce système, utiliser le désinstalleur officiel de Docker.');
    const res=spawnSync('/bin/sh',[path.resolve(__dirname,'../uninstall-docker-debian.sh')],{stdio:'inherit'});
    if(res.status!==0)throw Error('Désinstallation Docker interrompue.');
  }
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={pinned};
