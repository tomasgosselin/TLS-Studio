'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const port=Number(process.env.TLS_STUDIO_REFERENCE_PORT);
const origin=Number.isInteger(port)&&port>=1024&&port<=65535?'http://127.0.0.1:'+port:null;

function normalize(r,plan) {
  const {date,phase,ok,errors,dropped,offered,samples,setupBytes,setupMs,rate,p95,firstError,authentication,elapsed}=r;
  const {tx,rx,handshakes,active}=r.tls||r;
  const live=r.tx===undefined;
  return {date,phase,plan,ok,errors,dropped,offered,samples,setupBytes:setupBytes??(tx+rx),setupMs,rate,p95,
    firstError,duration:elapsed,tx:r.tx,rx:r.rx,handshakes:r.handshakes??Math.max(0,handshakes-(r.prepared??handshakes)),active,
    ...(live?{loadBytes:setupBytes===undefined?0:Math.max(0,tx+rx-setupBytes)}:{}),
    authBytes:authentication?authentication.rx+authentication.tx:0};
}

function archive() {
  const {settings,rows}=JSON.parse(fs.readFileSync(path.join(__dirname,'example.json'),'utf8'));
  const results=rows.map(({cipher,profile,mode,...r})=>({...r,errors:0,dropped:0,offered:r.ok,authBytes:0,
    plan:{version:1,profile,upstream:profile,entry:'direct',database:false,frontend:false,cipher,mode,...settings}}));
  const calibration=cipher=>results.filter(r=>r.plan.cipher===cipher&&r.plan.mode==='fresh')
    .map(r=>({id:r.plan.profile,tx:r.tx/r.ok,rx:r.rx/r.ok}));
  return {settings,results,AES:calibration('AES'),CHACHA:calibration('CHACHA')};
}

async function call(route,params) {
  const res=await fetch(origin+route,{redirect:'error',signal:AbortSignal.timeout(8000),
    ...(params?{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(params)}:{})});
  if(!res.ok) throw Error('Console externe · '+(await res.text()).slice(0,120));
  return res.json();
}
async function available() {
  if(!origin)return false;
  try {return (await call('/state')).scope==='sessions-caddy';} catch {return false;}
}
async function run(plan,report,update,signal){
  if(!await available()) throw Error('Console externe indisponible.');
  signal.throwIfAborted();
  await call('/run',{id:plan.profile,mode:plan.mode,seconds:plan.seconds,payload:plan.bytes,
    matrix:false,suite:plan.cipher==='AES'?0:1});
  let stopping=false;
  while(true) {
    await delay(500);
    const s=await call('/state');
    if(s.current) update(normalize(s.current,plan));
    if(!s.busy) {
      signal.throwIfAborted();
      if(s.phase!=='Terminé'||!s.current) throw Error(s.phase);
      return normalize(s.current,plan);
    }
    if(signal.aborted&&!stopping) {
      await call('/stop',{});
      stopping=true;
    }
    report(stopping?'Arrêt en cours':s.phase);
  }
}
module.exports={configured:Boolean(origin),archive,available,run,normalize};
