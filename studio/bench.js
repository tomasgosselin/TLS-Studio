'use strict';
const tls = require('node:tls');
const path = require('node:path');
const WebSocket = require('ws');
const {setTimeout: delay} = require('node:timers/promises');
const {BenchAgent,counters,request,connectWS,exchange} = require('../tlsbench/wire.cjs');
const {profile} = require('./plan');
const {credentials} = require('./service');
const {browserLogin} = require('../tlsbench/session.cjs');

function client(plan, root, port) {
  const p=profile(plan.profile,plan.cipher);
  const options=credentials(path.join(root,'client'),'client',p);
  const accounts=plan.sso?JSON.parse(require('node:fs').readFileSync(path.join(root,'client','accounts.json'))):null;
  return {...p, WebSocket, lane:0, accounts, address:'127.0.0.1', port, context:tls.createSecureContext(options)};
}

async function probe(target) {
  const agent=new BenchAgent(target);
  let ws;
  try {
    const body=Buffer.from('tls-studio');
    let token;
    if(target.accounts){
      const denied=await request(agent,'/api/echo',{body});
      if(denied.status!==401 && denied.status!==403)throw Error('API sans session · HTTP '+denied.status);
      token=await browserLogin(agent,target.accounts[0],request);
    }
    const res=await request(agent,'/api/echo',{body,token});
    if (res.status!==200 || !res.data.equals(body)) throw Error('Écho HTTP invalide');
    ws=await connectWS(agent,token);
    await exchange(ws,body);
  } finally {ws?.terminate();agent.destroy();}
}

async function measure(plan,target,update,signal) {
  const count=counters(), started=performance.now();
  const result={plan,date:new Date().toISOString(),phase:'Préparation',ok:0,errors:0,dropped:0,offered:0,
    samples:[],setupBytes:0,rx:0,tx:0,handshakes:0,rate:0,p95:null,duration:0,firstError:''};
  const clients=Array.from({length:plan.clients},()=>({
    agent:new BenchAgent(target,count,plan.mode!=='fresh'),busy:false,ws:null
  }));
  function cleanup() {
    for(const c of clients){c.ws?.terminate();c.agent.destroy();}
  }
  signal.addEventListener('abort',cleanup,{once:true});
  async function echo(c,i) {
    const body=Buffer.alloc(plan.bytes,65);
    body.writeUInt32BE(i);
    if(c.ws) return exchange(c.ws,body);
    const res=await request(c.agent,'/api/echo',{body,token:c.token,close:plan.mode==='fresh'});
    if (res.status!==200 || !res.data.equals(body)) throw Error('Écho incorrect, HTTP '+res.status);
  }
  update(result);
  try {
    if(plan.sso){
      const auth=counters(),agents=new Set();
      const interrupt=()=>{for(const a of agents)a.destroy();};
      result.phase='Connexion SSO';
      signal.addEventListener('abort',interrupt,{once:true});
      try{
        for(let i=0;i<clients.length;i+=3){
          signal.throwIfAborted();
          await Promise.all(clients.slice(i,i+3).map(async (c,j)=>{
            const agent=new BenchAgent(target,auth);
            agents.add(agent);
            try {c.token=await browserLogin(agent,target.accounts[i+j],request);}
            finally {agent.destroy();agents.delete(agent);}
          }));
          result.authBytes=auth.tx+auth.rx;
          result.users=Math.min(i+3,clients.length);
          update(result);
        }
      }finally{signal.removeEventListener('abort',interrupt);interrupt();}
      result.authMs=performance.now()-started;
      result.phase='Préparation';
    }
    if (plan.mode!=='fresh') {
      for(let i=0;i<clients.length;i+=8){
        signal.throwIfAborted();
        await Promise.all(clients.slice(i,i+8).map(async (c,j)=>{
          if (plan.mode==='keep') await echo(c,i+j);
          else c.ws=await connectWS(c.agent,c.token);
        }));
        update({...result,active:count.active,setupBytes:count.tx+count.rx});
      }
      if (count.active!==plan.clients) throw Error('Connexions préparées incomplètes');
      if(plan.mode==='storm') {
        await Promise.all(clients.map(c=>new Promise(resolve=>{
          c.ws.once('close',resolve);
          c.ws.terminate();
        })));
      }
    }
    const base={...count}, t0=performance.now(), latencies=[], inflight=new Set();
    result.setupBytes=base.rx+base.tx;
    result.setupMs=t0-started-(result.authMs||0);
    result.phase='En charge';
    let previous=t0, prevOk=0, prevBytes=0;
    function sample(final=false){
      const t=performance.now(), dt=t-previous;
      if (!final && dt<400) return;
      result.duration=(t-t0)/1000;
      result.rx=count.rx-base.rx;
      result.tx=count.tx-base.tx;
      result.handshakes=count.handshakes-base.handshakes;
      result.active=count.active;
      const bytes=result.rx+result.tx;
      if(dt>20) {
        result.samples.push({t:result.duration,rate:1000*(result.ok-prevOk)/dt,bytesPerSec:(bytes-prevBytes)*1000/dt});
        prevOk=result.ok;
        prevBytes=bytes;
        previous=t;
      }
      result.rate=result.ok/Math.max(.001,result.duration);
      result.p95=latencies.length?latencies.toSorted((a,b)=>a-b)[Math.ceil(latencies.length*.95)-1]:null;
      update(result);
    }
    async function send(c,i,due) {
      c.busy=true;
      try {
        if(plan.mode==='storm') c.ws=await connectWS(c.agent,c.token);
        await echo(c,i);
        result.ok++;
        latencies.push(performance.now()-due);
      } catch(err) {
        result.errors++;
        if(!result.firstError) result.firstError=err.message;
      } finally {c.busy=false;}
    }
    const storm=plan.mode==='storm';
    const total=storm?plan.clients:plan.seconds*plan.rate;
    const interval=setInterval(sample,450);
    try {
      for(let i=0;i<total;i++) {
        const due=t0+(storm?0:i*1000/plan.rate);
        if(due>performance.now()) await delay(due-performance.now(),undefined,{signal});
        signal.throwIfAborted();
        result.offered++;
        const c=clients[i%clients.length];
        if(c.busy || (!storm && performance.now()-due>=100)){result.dropped++;continue;}
        const work=send(c,i,due).finally(()=>inflight.delete(work));
        inflight.add(work);
      }
      await Promise.all(inflight);
      if(!storm) await delay(Math.max(0,plan.seconds*1000-performance.now()+t0),undefined,{signal});
      signal.throwIfAborted();
    } finally {clearInterval(interval);}
    result.phase=result.errors||result.dropped?'Avec pertes':'Terminé';
    sample(true);
    return result;
  } finally {signal.removeEventListener('abort',cleanup);cleanup();}
}
module.exports={client,probe,measure};
