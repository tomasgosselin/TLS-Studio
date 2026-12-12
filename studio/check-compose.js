'use strict';
// Deliberately separate from npm test. This suite downloads and starts real containers.
const test=require('node:test');
const assert=require('node:assert/strict');
const {deploy,close}=require('./runtime');
const {measure}=require('./bench');
const {validate}=require('./plan');
const {inspect,presets}=require('./topology');

for(const [name,settings] of [
  ['complete',{mode:'keep'}],
  ['nginx',{mode:'ws',profile:7,profiles:{login:0,oauth:7}}],
  ['caddy',{mode:'storm',cipher:'CHACHA',sso:true,sessionStore:'redis',profiles:{redeem:1,api:4}}],
]){
  test('Docker SSO · '+name,async t=>{
    const plan=validate({...inspect(presets[name]).config,...settings,clients:4,rate:8,seconds:1});
    const ctx={plan,target:'docker'};
    t.after(()=>close(ctx));
    // deploy also checks the unauthenticated API, the login, REST and WebSocket.
    await deploy(ctx,message=>t.diagnostic(message));
    const r=await measure(plan,ctx.client,()=>{},t.signal);
    assert.equal(r.users,4);
    assert.equal(r.errors+r.dropped,0,r.firstError);
    assert.equal(r.ok,plan.mode==='storm'?4:8);
    assert.equal(r.handshakes,plan.mode==='storm'?4:0);
  });
}
