'use strict';
// Each bridge shares only its own application's network namespace.
// Application listeners use loopback. The inter-container sockets require mTLS.
const fs=require('node:fs');
const http=require('node:http');
const https=require('node:https');
const {setTimeout:delay}=require('node:timers/promises');
const {createPublicKey}=require('node:crypto');
const {credentials}=require('./service');
const {kongConfig}=require('./stack');
const {profile}=require('./plan');
const {link}=require('./topology');
const plan=require('./lab.json');
const {port}=require('./runtime.json');
const role=process.argv[2], host='tlsbench.test:'+port;
const forwarded={host,'x-forwarded-host':host,'x-forwarded-proto':'https','x-forwarded-port':String(port)};
const params=(name,direction,sub='')=>credentials('/certs'+sub,direction,profile(link(plan,name),plan.cipher));

function proxy(server,listen,addr,dest,allowUpgrade=true) {
  const transport=dest.secure?https:http;
  const agent=new transport.Agent({keepAlive:true,maxSockets:128,maxCachedSessions:0,...dest.secure});
  function route(req,out,head){
    if(head&&!allowUpgrade)return out.destroy();
    const headers={...req.headers,...forwarded};
    delete headers['proxy-authorization'];
    if(dest.host==='api'){
      for(const name of ['cookie','authorization','x-forwarded-access-token']) delete headers[name];
    }
    if(role==='kong'&&dest.port===8000&&plan.sso&&headers['x-forwarded-access-token']){
      headers['x-forwarded-access-token']='Bearer '+headers['x-forwarded-access-token'];
    }
    if(!head) delete headers.connection;
    const upstream=transport.request({host:dest.host,port:dest.port,servername:'tlsbench.test',
      method:req.method,path:req.url,headers,agent,timeout:20000});
    upstream.on('error',()=>out.destroy());
    upstream.on('timeout',()=>upstream.destroy());
    req.on('error',()=>upstream.destroy());
    out.on('error',()=>upstream.destroy());
    upstream.on('response',reply=>{
      if(head){reply.destroy();out.destroy();return;}
      const headers={...reply.headers};
      delete headers.connection;
      delete headers['keep-alive'];
      out.writeHead(reply.statusCode,headers);
      reply.on('error',()=>out.destroy());
      reply.pipe(out);
    });
    upstream.on('upgrade',(reply,back,extra)=>{
      out.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Accept: '+reply.headers['sec-websocket-accept']+'\r\n\r\n');
      if(extra.length)out.write(extra);
      if(head.length)back.write(head);
      back.on('error',()=>out.destroy());
      out.on('close',()=>back.destroy());
      back.on('close',()=>out.destroy());
      back.pipe(out).pipe(back);
    });
    if(head)upstream.end();else req.pipe(upstream);
  }
  server.keepAliveTimeout=75000;
  server.on('request',(req,res)=>route(req,res));
  server.on('upgrade',route);
  server.listen(listen,addr);
}
function incoming(name,port,local,sub=''){
  proxy(https.createServer({...params(name,'server',sub),requestCert:true}),port,'0.0.0.0',
    {host:'127.0.0.1',port:local},role!=='keycloak');
}
function outgoing(name,port,host,peer,sub=''){
  proxy(http.createServer(),port,'127.0.0.1',{host,port:peer,
    secure:{...params(name,'client',sub),servername:'tlsbench.test'}},name!=='redeem');
}

async function bootstrap(){
  // Keycloak binds to loopback in this namespace. Only the public signing key is shared.
  for(let i=0;i<200;i++){
    try {
      const res=await fetch('http://127.0.0.1:8080/realms/tlsbench/protocol/openid-connect/certs',
        {headers:forwarded,redirect:'error',signal:AbortSignal.timeout(2500)});
      if(!res.ok)throw Error('Keycloak not ready');
      const jwk=(await res.json()).keys.find(k=>k.use==='sig'&&k.alg==='RS256');
      const key=createPublicKey({key:jwk,format:'jwk'}).export({format:'pem',type:'spki'});
      fs.writeFileSync('/signing/jwt.pem',key);
      if(plan.gateway)fs.writeFileSync('/signing/kong.json',JSON.stringify(kongConfig('https://'+host+'/realms/tlsbench',key)));
      fs.writeFileSync('/tmp/ready','ok');
      return;
    } catch {await delay(1000);}
  }
  throw Error('Keycloak signing key unavailable');
}
if(role==='keycloak'){
  incoming('login',8443,8080);
  incoming('redeem',8444,8080,'/redeem');
  bootstrap().catch(err=>{console.error(err.message);process.exit(1);});
} else if(role==='oauth'){
  incoming('oauth',8443,4200);
  outgoing('redeem',27000,'keycloak',8444,'/redeem');
  const next=plan.gateway?'kong':'api';
  outgoing(next,26000,next,8443);
} else if(role==='kong'){
  incoming('kong',8443,8000);
  outgoing('api',26000,'api',8443);
} else throw Error('Unknown bridge');
