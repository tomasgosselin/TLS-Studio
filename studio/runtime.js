'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const {randomBytes} = require('node:crypto');
const {execFile,spawn}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const {projectFiles,writeProject,archive}=require('./project');
const {prepare,openssl}=require('./pki');
const {apiService,proxyService}=require('./service');
const {client,probe}=require('./bench');
const {dockerProxies}=require('./topology');

const alias=process.env.TLS_STUDIO_SSH;
if(alias && !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$/.test(alias)) throw Error('Alias SSH invalide');
const ssh=['-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=6'];
function command(program,args,cwd,input,onProgress) {
  return new Promise((resolve,reject)=>{
    const child=execFile(program,args,{cwd,windowsHide:true,timeout:600000,maxBuffer:4*1024*1024},(err,stdout,stderr)=>{
      if(!err) return resolve(stdout.trim());
      const reason=err.code==='ENOENT'?program+' introuvable':(stderr||err.message).trim().slice(-440);
      reject(Error(reason));
    });
    if(onProgress)child.stderr.on('data',onProgress);
    child.stdin.on('error',()=>{});
    child.stdin.end(input);
  });
}
async function freePort(){
  const server=net.createServer();
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}

async function startContainers(ctx,report) {
  const {root,plan,target,name,port}=ctx;
  const remote=target==='ssh';
  const project=projectFiles(plan,port);
  writeProject(root,project);
  report('Génération du projet Compose');
  const shell=(cmd,progress)=>command('ssh',[...ssh,alias,cmd],root,null,progress);
  const local=(args,progress)=>command('docker',['compose','-p',name,...args],root,null,progress);
  if(remote) {
    if(!alias) throw Error('Hôte SSH absent de la configuration locale');
    report('Vérification de Docker sur '+alias);
    await shell('docker compose version');
    const items=Object.keys(project).filter(k=>!k.startsWith('app/'));
    items.push('app','private/api');
    if(plan.entry!=='direct') items.push('private/edge');
    if(plan.sso)items.push('private/oauth','private/keycloak','private/secret','private/cookie','private/realm.json');
    if(plan.gateway)items.push('private/kong');
    const bundle=await archive(root,items);
    await shell('umask 077 && mkdir '+name);
    ctx.remoteDir=true;
    await command('ssh',[...ssh,alias,'cd '+name+' && tar xzf -'+
      (plan.sso?' && chmod 444 private/realm.json private/cookie private/secret':'')+
      (plan.gateway&&!plan.sso?' && chmod 755 public && chmod 444 public/kong.json':'')],root,bundle);
  } else {
    await local(['version']);
  }
  // Only surface known milestones. Compose's raw output can contain local paths.
  const seen=new Set();
  function progress(data){
    for(const [pattern,label] of [
      [/\bPulling\b/,'Docker · téléchargement des images manquantes'],
      [/\bCreating\b/,'Docker · création du réseau et des conteneurs'],
      [/keycloak-mtls-1\s+Waiting/,'Keycloak · import du royaume et des comptes'],
      [/keycloak-mtls-1\s+Healthy/,'Keycloak prêt · démarrage des services authentifiés'],
      [/-edge-1\s+Started/,'Proxy d’entrée démarré']
    ])if(!seen.has(label)&&pattern.test(data)){seen.add(label);report(label);}
  }
  ctx.compose=async action=>{
    const params=action==='up'?['--progress','plain','up','-d']:['down','--volumes'];
    const notify=action==='up'?progress:null;
    if(remote) return shell('cd '+name+' && docker compose -p '+name+' '+params.join(' '),notify);
    return local(params,notify);
  };
  report('Démarrage des services Docker');
  await ctx.compose('up');
  if(remote){
    const tunnel=spawn('ssh',[...ssh,'-o','ExitOnForwardFailure=yes','-N','-L',
      '127.0.0.1:'+port+':127.0.0.1:'+port,alias],{windowsHide:true,stdio:'ignore'});
    ctx.tunnel=tunnel;
    tunnel.on('error',()=>{ctx.tunnelFailed=true;});
  }
  return port;
}
async function close(ctx) {
  if(!ctx?.root) return;
  for(const handle of ctx.handles) handle.close();
  ctx.tunnel?.kill();
  if(ctx.compose) await ctx.compose('down');
  if(ctx.remoteDir) {
    if(!/^tlsstudio-[a-f0-9]{16}$/.test(ctx.name)) throw Error('Identifiant de déploiement incorrect');
    await command('ssh',[...ssh,alias,'rm -rf -- '+ctx.name],ctx.root);
  }
  fs.rmSync(ctx.root,{recursive:true,force:true});
}
async function deploy(ctx,report) {
  const {plan,target}=ctx;
  if(plan.entry==='reference') throw Error('Le parcours externe requiert une console configurée');
  if(target==='native' && dockerProxies.includes(plan.entry)) throw Error('Ce proxy nécessite Docker dans cet atelier');
  if(!['native','docker','ssh'].includes(target)) throw Error('Cible inconnue');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'tls-studio-'));
  Object.assign(ctx,{name:'tlsstudio-'+randomBytes(8).toString('hex'),root,handles:[]});
  require('./cleanup').mark(ctx);
  const certs=path.join(root,'private');
  fs.mkdirSync(certs,{mode:0o700});
  report('Création des certificats mTLS');
  if(target!=='native')ctx.port=await freePort();
  await prepare(certs,plan,ctx.port);
  ctx.signal?.throwIfAborted();
  let port;
  if(target==='native') {
    report('Démarrage de l’API'+(plan.database?' et de SQLite':''));
    const api=await apiService(plan,path.join(certs,'api'),0,'127.0.0.1');
    ctx.handles.push(api);
    port=api.port;
    if(plan.entry==='node') {
      report('Démarrage du proxy Node.js');
      const edge=await proxyService(plan,path.join(certs,'edge'),0,'127.0.0.1',{host:'127.0.0.1',port});
      ctx.handles.push(edge);
      port=edge.port;
    }
  } else port=await startContainers(ctx,report);
  report('Contrôle des échos REST et WebSocket');
  ctx.client=client(plan,certs,port);
  for(let i=0;;i++) {
    ctx.signal?.throwIfAborted();
    if(ctx.tunnelFailed || (ctx.tunnel && ctx.tunnel.exitCode!==null)) throw Error('Ouverture du tunnel SSH impossible');
    try {await probe(ctx.client);break;}
    catch (err) {
      if(target==='native'||i>=(plan.gateway||plan.sso?60:24)) throw err;
      await delay(500);
    }
  }
  report('Parcours mTLS vérifié');
}
async function diagnostics(){
  const check=(file,args,pattern)=>new Promise(resolve=>{
    execFile(file,args,{timeout:6500,windowsHide:true},(error,stdout)=>resolve(!error&&pattern.test(stdout)));
  });
  const [pki,archive,docker,daemon]=await Promise.all([
    check(openssl(),['list','-signature-algorithms'],/ML-DSA-65/i),
    check('tar',['--version'],/tar/i),
    check('docker',['compose','version'],/Compose/i),
    check('docker',['info','--format','{{.OSType}}'],/linux/i)
  ]);
  return {node:process.versions.node,tls:process.versions.openssl,pki,archive,docker,daemon};
}
module.exports={deploy,close,alias,diagnostics};
