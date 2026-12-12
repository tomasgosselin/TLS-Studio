'use strict';
// A single definition of the workload order and acceptance rules for browser and server.
const campaign=(()=>{
  const modes=['fresh','keep','ws','storm'];
  const topologyModel=typeof module==='undefined'?topology:require('./topology');
  function profiles(plan){
    const map=fn=>{
      const p={...plan,profile:fn(plan.profile),upstream:fn(plan.upstream)};
      if(plan.profiles)p.profiles=Object.fromEntries(Object.entries(plan.profiles).map(([k,v])=>[k,fn(v)]));
      return p;
    };
    const active=topologyModel.inspect(topologyModel.nodes(plan)).edges.filter(e=>e[2]);
    const classical=active.every(e=>(topologyModel.link(plan,e[2])&3)===0);
    return {a:map(v=>v&4),b:classical?map(v=>v|3):plan,classical};
  }
  function queue(plan,compare,all){
    const {a,b,classical}=profiles(plan);
    if(!all)return compare&&!classical?[a,b]:[plan];
    // One deployment per variant. Each trial creates new sessions, counters and agents.
    return [a,b].flatMap(p=>modes.map(mode=>({...p,mode})));
  }
  function groups(history){
    const result=new Map();
    for(const row of history)if(row.campaign&&row.batch){
      if(!result.has(row.batch))result.set(row.batch,[]);
      result.get(row.batch).push(row);
    }
    return result;
  }
  function bytes(r,metric){
    const api=r.loadBytes??r.rx+r.tx;
    return ({load:api,auth:r.authBytes??0,setup:r.setupBytes,total:api+r.setupBytes+(r.authBytes??0),
      p95:r.p95,handshakes:r.handshakes})[metric];
  }
  function valid(r){
    const p=r.plan;
    const expected=p.mode==='storm'?p.clients:p.rate*p.seconds;
    return r.errors===0&&r.dropped===0&&r.ok===expected&&r.offered===expected&&
      (!p.sso||r.users===p.clients)&&['load','total','setup','p95','handshakes'].every(k=>Number.isFinite(bytes(r,k))&&bytes(r,k)>=0);
  }
  function pairs(rows){
    return modes.map(mode=>{
      const select=variant=>rows.filter(r=>r.plan.mode===mode&&r.variant===variant);
      const left=select('A'),right=select('B'),a=left[0],b=right[0];
      if(!a||!b)return {mode,a,b,status:'pending'};
      const same=a.batch===b.batch&&a.target===b.target&&left.length===1&&right.length===1&&
        JSON.stringify(a.plan)===JSON.stringify(profiles(b.plan).a);
      return {mode,a,b,status:same&&valid(a)&&valid(b)?'ok':'invalid'};
    });
  }
  return {modes,profiles,queue,groups,pairs,bytes,valid};
})();
if(typeof module!=='undefined')module.exports=campaign;
