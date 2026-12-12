'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {defaults,validate}=require('./plan');
const {dockerProxies}=require('./topology');
const {deploy,close,alias,diagnostics}=require('./runtime');
const campaign=require('./campaign');
const {download}=require('./project');
const {measure}=require('./bench');
const reference=require('./reference');
const archive=reference.archive();
const languages=require('./locales').loadLanguages();
const historyPath=path.join(process.env.STUDIO_IN_CONTAINER==='1'?'/data':process.env.STUDIO_DATA||__dirname,'.runs.json');

function plans(input,compare,all=false) {
  return campaign.queue(validate(input),compare,all);
}

function studio(store=historyPath) {
  const state={busy:false,steps:[],history:[],current:null,error:null,ssh:alias||null,reference:false,external:reference.configured,defaults,
    boxed:process.env.STUDIO_IN_CONTAINER==='1',wsl:Boolean(process.env.WSL_DISTRO_NAME),
    instance:store?require('./cleanup').instance(store):null};
  if(store && fs.existsSync(store)) state.history=JSON.parse(fs.readFileSync(store,'utf8'));
  let job,control,cleaning=false;
  function report(message){
    if(state.steps.at(-1)!==message) state.steps.push(message);
  }
  async function execute(queue,target) {
    const {signal}=control;
    const {batch}=state;
    const series=queue.length===8;
    const span=series?4:1;
    try {
      for(let offset=0;offset<queue.length;offset+=span){
        signal.throwIfAborted();
        const plan=queue[offset];
        const ctx={plan,target,signal};
        const variant=offset?'B':'A';
        state.index=offset+1;
        state.current=null;
        report(queue.length===1?'Plan validé':variant==='A'?'A · Profil classique':'B · Profil comparé');
        try {
          if(plan.entry!=='reference')await deploy(ctx,report);
          for(let index=offset;index<offset+span;index++){
            signal.throwIfAborted();
            const trial=queue[index];
            state.index=index+1;
            state.current=null;
            const update=result=>{state.current={...result,plan:trial,target,batch,variant,campaign:series};};
            report(series?variant+' · '+({fresh:'REST pur',keep:'Keep-alive',ws:'WebSocket',storm:'Reconnexion'})[trial.mode]:'Mesure du trafic');
            const result=plan.entry==='reference'?await reference.run(trial,report,update,signal):
              await measure(trial,ctx.client,update,signal);
            signal.throwIfAborted();
            update(result);
            const history=[state.current,...state.history];
            while(history.length>40){
              const oldest=history.pop();
              if(oldest.campaign)while(history.at(-1)?.batch===oldest.batch)history.pop();
            }
            if(store) {
              fs.writeFileSync(store+'.tmp',JSON.stringify(history),{mode:0o600});
              fs.renameSync(store+'.tmp',store);
            }
            state.history=history;
          }
        }finally{
          if(ctx.root){
            report('Arrêt du laboratoire temporaire');
            try {await close(ctx);}
            catch(e){throw Error('Nettoyage à vérifier pour '+ctx.name+' dans '+ctx.root+' · '+e.message);}
          }
        }
      }
      report('Mesures enregistrées');
    } catch(e) {
      if(signal.aborted && !e.message.includes('Nettoyage')) report('Essai interrompu');
      else {state.error=e.message;report('Erreur');}
    } finally {state.busy=false;}
  }
  const staticFiles={'/':['index.html','text/html'],'/ui.js':['ui.js','text/javascript'],
    '/i18n.js':['i18n.js','text/javascript'],
    '/campaign.js':['campaign.js','text/javascript'],'/report.js':['report.js','text/javascript'],
    '/report.css':['report.css','text/css'],'/learn.js':['learn.js','text/javascript'],
    '/tutorial.css':['tutorial.css','text/css'],'/tutorial.js':['tutorial.js','text/javascript'],
    '/theme.css':['theme.css','text/css'],'/theme.js':['theme.js','text/javascript'],
    '/style.css':['style.css','text/css'],'/capacity.js':['capacity.js','text/javascript'],
    '/editor.js':['editor.js','text/javascript'],'/topology.js':['topology.js','text/javascript'],'/editor.css':['editor.css','text/css']};
  const server=http.createServer(async(req,res)=>{
    const send=(code,data,type='application/json')=>{
      res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"});
      res.end(type==='application/json'?JSON.stringify(data):data);
    };
    const host='127.0.0.1:'+server.address().port;
    if(req.headers.host!==host || (req.url!=='/' && ['cross-site','same-site'].includes(req.headers['sec-fetch-site']))) return send(403,{error:'Origine refusée'});
    try {
      if(req.method==='GET'){
        if(Object.hasOwn(staticFiles,req.url)){
          const [name,mime]=staticFiles[req.url];
          return send(200,fs.readFileSync(path.join(__dirname,name)),mime);
        }
        if(req.url==='/api/languages') return send(200,languages);
        if(req.url==='/api/data') return send(200,archive);
        if(req.url==='/api/state') return send(200,state);
        if(req.url==='/api/reference') {
          state.reference=await reference.available();
          return send(200,{online:state.reference});
        }
      }
      if(req.method==='POST') {
        if(req.headers.origin!=='http://'+host || req.headers['content-type']!=='application/json') return send(403,{error:'Origine refusée'});
        let raw='';
        for await(const chunk of req){raw+=chunk;if(raw.length>4096) return send(413,{error:'Plan trop volumineux'});}
        const body=JSON.parse(raw);
        if(cleaning)return send(409,{error:'Nettoyage en cours'});
        if(req.url==='/api/reset'){
          if(state.busy)return send(409,{error:'Arrête la mesure avant le nettoyage.'});
          if(!['history','full'].includes(body.scope)||body.confirm!=='EFFACER')return send(400,{error:'Confirmation requise'});
          cleaning=true;
          try{
            const result=await require('./cleanup').clean(store,body.scope==='full');
            Object.assign(state,{history:[],current:null,steps:[],error:null,campaign:false,batch:null,
              startedAt:null,activePlan:null,activeTarget:null,index:0,total:0});
            send(200,result);
            if(body.shutdown===true&&body.scope==='full')server.close();
            return;
          }finally{cleaning=false;}
        }
        if(req.url==='/api/check')return send(200,await diagnostics());
        if(req.url==='/api/stop'){
          if(state.busy) control.abort();
          return send(202,{});
        }
        if(req.url==='/api/validate') return send(200,validate(body.plan));
        if(req.url==='/api/export'){
          const bundle=await download(validate(body.plan));
          res.setHeader('Content-Disposition','attachment; filename=tls-studio.tar.gz');
          return send(200,bundle,'application/gzip');
        }
        if(req.url==='/api/run') {
          if(state.busy) return send(409,{error:'Un essai est en cours.'});
          if('campaign' in body&&typeof body.campaign!=='boolean')throw Error('Campagne invalide');
          const queue=plans(body.plan,body.compare,body.campaign);
          if(queue[0].entry==='reference'&&!reference.configured)throw Error('Console externe non configurée');
          const target=queue[0].entry==='reference'?'reference':body.target;
          if(!['native','docker','ssh','reference'].includes(target) || (target==='reference' && queue[0].entry!=='reference') ||
             (target==='ssh'&&!alias) || (target==='native' && dockerProxies.includes(queue[0].entry))) throw Error('Cible incompatible');
          control=new AbortController();
          Object.assign(state,{busy:true,error:null,steps:[],current:null,total:queue.length,startedAt:Date.now(),activeTarget:target,
            activePlan:queue.length===8?{...queue.at(-1),mode:validate(body.plan).mode}:queue.at(-1),campaign:queue.length===8,batch:randomUUID(),index:1});
          job=execute(queue,target);
          return send(202,{});
        }
      }
      return send(404,{error:'Introuvable'});
    } catch(e) {send(400,{error:e.message});}
  });
  server.shutdown=async()=>{server.close();control?.abort();await job;};
  return server;
}
if(require.main===module){
  const server=studio();
  const port=Number(process.env.STUDIO_PORT||9190);
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Port du studio invalide');
  server.on('error',error=>{
    console.error(error.code==='EADDRINUSE'?'Studio déjà lancé ou port occupé · '+port:error.message);
    process.exitCode=1;
  });
  server.listen(port,process.env.STUDIO_IN_CONTAINER==='1'?'0.0.0.0':'127.0.0.1',()=>{
    const url='http://127.0.0.1:'+port+'/';
    console.log('TLS Studio · '+url);
    if(process.platform==='win32' && process.argv.includes('--open')){
      require('node:child_process').execFile('explorer.exe',[url],{windowsHide:true},()=>{});
    }
  });
  for(const name of ['SIGINT','SIGTERM']) process.once(name,()=>server.shutdown());
}
module.exports={plans,studio};
