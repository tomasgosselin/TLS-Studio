'use strict';
// A fresh local example. Only anonymous aggregate counters leave the measurement loop.
const fs=require('node:fs');
const path=require('node:path');
const {deploy,close}=require('./runtime');
const {validate}=require('./plan');
const {measure}=require('./bench');
async function example(){
  const settings={clients:12,rate:30,seconds:3,bytes:256};
  const rows=[];
  for(const cipher of ['AES','CHACHA'])for(let profile=0;profile<8;profile++){
    const plan=validate({...settings,entry:'direct',frontend:false,database:false,cipher,profile,upstream:profile});
    const ctx={target:'native',plan};
    try{
      await deploy(ctx,()=>{});
      for(const mode of ['fresh','keep','ws','storm']){
        const r=await measure({...plan,mode},ctx.client,()=>{},new AbortController().signal);
        const expected=mode==='storm'?plan.clients:plan.rate*plan.seconds;
        if(r.ok!==expected||r.errors||r.dropped||r.handshakes!==(['fresh','storm'].includes(mode)?expected:0))
          throw Error('Incomplete sample · '+[cipher,profile,mode,r.ok,r.errors,r.dropped,r.handshakes].join(' '));
        const {ok,rx,tx,setupBytes,handshakes}=r;
        rows.push({cipher,profile,mode,ok,rx,tx,setupBytes,handshakes,p95:+r.p95.toFixed(3)});
      }
      console.log(cipher,profile,rows.length);
    }finally{await close(ctx);}
  }
  fs.writeFileSync(path.join(__dirname,'example.json'),JSON.stringify({settings,rows},null,2)+'\n');
}
example().catch(e=>{console.error(e.message);process.exitCode=1;});
