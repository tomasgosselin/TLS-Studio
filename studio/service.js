'use strict';
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const {WebSocketServer} = require('ws');
const {profile} = require('./plan');
const {link} = require('./topology');

function credentials(dir,role,p) {
  const peer=role==='server'?'client':'server';
  const read=file=>fs.readFileSync(path.join(dir,file));
  return {key:read(role+'.key'),cert:read(role+'.crt'),ca:read(peer+'.ca'),
    minVersion:'TLSv1.3',maxVersion:'TLSv1.3',ciphers:p.suite,ecdhCurve:p.group,sigalgs:p.sigalgs,
    rejectUnauthorized:true};
}

function apiService(plan, dir, port, address) {
  const p=profile(plan.entry==='direct'?plan.profile:link(plan,'api'),plan.cipher);
  const server=https.createServer({...credentials(dir,'server',p),requestCert:true});
  const wss=new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:4096});
  let db, record;
  if (plan.database) {
    const {DatabaseSync}=require('node:sqlite');
    db=new DatabaseSync(':memory:');
    db.exec('CREATE TABLE totals(messages INTEGER, bytes INTEGER); INSERT INTO totals VALUES(0,0)');
    record=db.prepare('UPDATE totals SET messages=messages+1, bytes=bytes+?');
  }
  server.on('request',(req,res)=>{
    if (plan.frontend!==false && ['/','/front/'].includes(req.url) && req.method==='GET') {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      res.end(fs.readFileSync(path.join(__dirname,'front.html')));
      return;
    }
    if(req.url!=='/api/echo'||req.method!=='POST') {res.writeHead(404).end();return;}
    let length=0;
    const chunks=[];
    req.on('data',chunk=>{
      length+=chunk.length;
      if (length>4096) {req.destroy();return;}
      chunks.push(chunk);
    });
    req.on('end',()=>{
      record?.run(length);
      res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':length});
      res.end(Buffer.concat(chunks));
    });
    req.on('error',()=>{});
  });
  server.on('upgrade',(req,socket,head)=>{
    if (req.url!=='/api/ws') return socket.destroy();
    wss.handleUpgrade(req,socket,head,ws=>{
      ws.on('error',()=>{});
      ws.on('message',(data,binary)=>{
        if (!binary) return ws.close(1003);
        record?.run(data.length);
        ws.send(data);
      });
    });
  });
  server.keepAliveTimeout=75000;
  server.on('close',()=>{wss.close();db?.close();});
  return listen(server,port,address);
}

function proxyService(plan,dir,port,address,upstream) {
  const incoming=profile(plan.profile,plan.cipher), outgoing=profile(link(plan,'api'),plan.cipher);
  const server=https.createServer({...credentials(dir,'server',incoming),requestCert:true});
  const agent=new https.Agent({...credentials(dir,'client',outgoing),servername:'tlsbench.test',
    keepAlive:true,maxCachedSessions:0,maxSockets:120,maxFreeSockets:100});
  function route(req,res,head) {
    const upgrade=Boolean(head);
    if (!['/','/front/','/api/echo','/api/ws'].includes(req.url)) return res.destroy();
    const headers={host:'tlsbench.test'};
    if(upgrade) {
      headers.upgrade='websocket';
      headers.connection='Upgrade';
      for(const field of ['sec-websocket-key','sec-websocket-version']) headers[field]=req.headers[field]||'';
    } else if (req.headers['content-length']) headers['content-length']=req.headers['content-length'];
    const target=https.request({...upstream,agent,headers,path:req.url,method:req.method,timeout:12000});
    target.on('timeout',()=>target.destroy());
    target.on('error',()=>res.destroy());
    res.on('error',()=>target.destroy());
    req.on('error',()=>target.destroy());
    target.on('response',reply=>{
      if(upgrade) {reply.destroy();res.destroy();return;}
      const headers={...reply.headers};
      delete headers.connection;
      delete headers['keep-alive'];
      res.writeHead(reply.statusCode,headers);
      reply.on('error',()=>res.destroy());
      reply.pipe(res);
    });
    target.on('upgrade',(reply,back,extra)=>{
      const accept=reply.headers['sec-websocket-accept'];
      res.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
      if (extra.length) res.write(extra);
      if (head.length) back.write(head);
      back.on('error',()=>res.destroy());
      res.on('close',()=>back.destroy());
      back.on('close',()=>res.destroy());
      back.pipe(res).pipe(back);
    });
    if (upgrade) target.end();
    else req.pipe(target);
  }
  server.keepAliveTimeout=75000;
  server.on('request',(req,res)=>route(req,res));
  server.on('upgrade',route);
  server.on('close',()=>agent.destroy());
  return listen(server,port,address);
}

function listen(server,port,address) {
  return new Promise((resolve,reject)=>{
    const sockets=new Set();
    server.on('connection',socket=>{
      sockets.add(socket);
      socket.once('close',()=>sockets.delete(socket));
    });
    server.once('error',reject);
    server.listen(port,address,()=>resolve({
      port:server.address().port,
      close(){for(const socket of sockets) socket.destroy();server.close();}
    }));
  });
}
if (require.main===module) {
  const plan=require('./lab.json');
  const job=process.argv[2]==='edge'
    ? proxyService(plan,'/certs',8443,'0.0.0.0',{host:'api',port:8443})
    : apiService(plan,'/certs',8443,'0.0.0.0');
  job.catch(err=>{console.error(err.message);process.exitCode=1;});
}
module.exports={apiService,proxyService,credentials};
