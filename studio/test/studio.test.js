'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const tls=require('node:tls');
const {execFileSync}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const {defaults,validate}=require('../plan');
const {plans,studio}=require('../index');
const {deploy,close}=require('../runtime');
const {measure}=require('../bench');
const {download,projectFiles}=require('../project');
const {projectLink}=require('../capacity');
const {normalize,archive}=require('../reference');
const topology=require('../topology');
const {kongConfig}=require('../stack');

test('empty canvas, dependency completion and six independent mTLS links',()=>{
  assert.deepEqual(topology.inspect([]).missing,['client','api']);
  const draft=['oauth','kong'];
  const {missing}=topology.inspect(draft);
  const filled=topology.inspect([...draft,...missing]);
  assert.equal(filled.issues.length,0);
  assert.equal(filled.edges.filter(e=>e[2]).length,6);
  assert.deepEqual(filled.route,['client','nginx','oauth','kong','api']);
  assert.deepEqual(new Set(topology.nodes(filled.config)),new Set([...draft,...missing]));
  assert.equal(topology.inspect(['node','oauth']).conflict,true);
  for(const ids of Object.values(topology.presets).filter(p=>p.length)){
    const plan=validate(topology.inspect(ids).config);
    assert.deepEqual(new Set(topology.nodes(plan)),new Set(ids));
  }
  const plan=validate({...filled.config,profiles:{login:0,oauth:7,redeem:1,kong:2,api:3},layout:{api:[.2,.3]}});
  assert.deepEqual(plans(plan,true)[0].profiles,{login:0,oauth:4,redeem:0,kong:0,api:0});
  assert.equal(topology.link(plan,'login'),0);
  assert.equal(topology.link(plan,'oauth'),7);
  for(const patch of [{sso:true,entry:'node'},{frontend:false},{gateway:'yes'},{profiles:{invalid:0}},
    {profiles:{api:8}},{layout:{client:[2,.5]}},{layout:{oauth:['foo',.5]}},{layout:{wrong:[0,0]}}]){
    assert.throws(()=>validate({...plan,...patch}));
  }
});

test('SSO project provisions only the selected services and generates secrets on the target',async t=>{
  const plan=validate({entry:'nginx',sso:true,gateway:true,clients:3,profiles:{login:0,redeem:1,kong:2}});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-sso-test-'));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  const files=projectFiles(plan,21590);
  const {services}=JSON.parse(files['compose.yaml']);
  assert.ok(files['start.cmd']&&files['start.sh']);
  assert.ok(!Object.keys(files).some(n=>n.startsWith('private/')));
  assert.equal(services.redis.network_mode,'none');
  assert.equal(services['kong-mtls'].network_mode,'service:kong');
  assert.equal(services.bench.network_mode,'service:edge');
  assert.deepEqual(Object.keys(services).filter(k=>services[k].ports),['edge']);
  assert.ok(services.oauth.command.includes('--code-challenge-method=S256'));
  assert.equal(kongConfig('issuer','key').plugins[0].name,'jwt');
  assert.equal(kongConfig().plugins,undefined);
  assert.equal(JSON.parse(projectFiles({...plan,gateway:false,profiles:{}})['compose.yaml']).services.kong,undefined);
  const gateway=projectFiles({...plan,sso:false,profiles:{}});
  assert.equal(JSON.parse(gateway['compose.yaml']).services.oauth,undefined);
  assert.ok(gateway['public/kong.json']);
  require('../project').writeProject(dir,files);
  execFileSync(process.execPath,['pki.js'],{cwd:dir});
  const read=name=>fs.readFileSync(path.join(dir,'private',name));
  const realm=JSON.parse(read('realm.json'));
  assert.equal(realm.users.length,3);
  assert.deepEqual(realm.clients[0].redirectUris,['https://tlsbench.test:21590/oauth2/callback']);
  assert.equal(realm.clients[0].secret,read('secret').toString());
  assert.equal(JSON.parse(read('client/accounts.json')).length,3);
  const cert=name=>new (require('node:crypto').X509Certificate)(read(name+'/server.crt'));
  assert.equal(cert('keycloak').publicKey.asymmetricKeyType,'ec');
  assert.equal(cert('kong').publicKey.asymmetricKeyType,'ml-dsa-65');
  assert.ok(!cert('keycloak').checkIssued(new (require('node:crypto').X509Certificate)(read('oauth/redeem/server.ca'))));
});

test('alternative proxies and session stores survive editor, import and Compose export',()=>{
  for(const entry of topology.dockerProxies){
    for(const sessionStore of topology.stores){
      const plan=validate({entry,sso:true,gateway:true,sessionStore,profiles:{login:0,oauth:7}});
      const ids=topology.nodes(plan);
      const check=topology.inspect(ids);
      assert.deepEqual(check.issues,[]);
      assert.deepEqual(check.route,['client',entry,'oauth','kong','api']);
      assert.deepEqual(check.edges.find(e=>e[2]==='login'),[entry,'keycloak','login']);
      assert.equal(check.config.sessionStore,sessionStore);
      assert.equal(check.edges.filter(e=>e[2]).length,6);
      const files=projectFiles(plan);
      assert.deepEqual(JSON.parse(files['lab.json']),plan);
      const {services}=JSON.parse(files['compose.yaml']);
      assert.deepEqual(topology.stores.filter(k=>services[k]),[sessionStore]);
      assert.equal(services[sessionStore].network_mode,'none');
      assert.ok(services.oauth.depends_on[sessionStore]);
      assert.match(services.edge.image,new RegExp('^'+entry+'@sha256:[0-9a-f]{64}$'));
      assert.deepEqual(Object.keys(services).filter(k=>services[k].ports),['edge']);
      const config=files[({caddy:'Caddyfile',nginx:'nginx.conf',haproxy:'haproxy.cfg'})[entry]];
      assert.match(config,/require_and_verify|ssl_verify_client on|verify required/);
      assert.match(config,/keycloak:8443/);
      assert.match(config,/oauth:8443/);
      assert.match(config,/\/certs\/login\/client\./);
      assert.ok(!Object.keys(files).some(n=>/\.pem$|\.key$|private\//.test(n)));
    }
  }
  assert.throws(()=>validate({sessionStore:'valkey'}));
  assert.throws(()=>validate({entry:'nginx',sso:true,sessionStore:'other'}));
  assert.deepEqual(topology.inspect(['client','api','haproxy','kong']).missing,[]);
  assert.deepEqual(topology.inspect(['nginx','valkey','client','api']).missing,['oauth','keycloak','front']);
});

test('strict plans, bounded workload and fixed targets',()=>{
  for(const body of [null,[],{profile:-1},{bytes:3},{rate:201},{clients:0},{seconds:61},{database:'false'},
    {host:'example.org'},{entry:'other'},{entry:'reference'},{cipher:'none'},{mode:'other'}]){
    assert.throws(()=>validate(body));
  }
  assert.deepEqual(plans({profile:7,upstream:1},true),[{...defaults,profile:4,upstream:0},
    {...defaults,profile:7,upstream:1}]);
  assert.equal(plans({entry:'direct',profile:0},true).length,1);
});

test('Anonymous direct API sample and projection preserve both directions and phase boundaries',()=>{
  const data=archive();
  assert.equal(data.results.length,64);
  assert.equal(data.results.reduce((n,r)=>n+r.ok,0),4512);
  assert.deepEqual(data.results.filter(r=>r.plan.mode==='ws'&&r.plan.profile<4&&r.plan.cipher==='AES')
    .map(r=>r.rx+r.tx),[51120,51120,51120,51120]);
  const projection=projectLink(data.AES,3,{groupA:60,groupB:20,perA:1,perB:2,window:60,uplink:1000,usedRx:50,usedTx:30});
  assert.equal(projection.sessions,100);
  assert.ok(projection.tx.bytes+projection.rx.bytes>10000);
  assert.equal(projection.tx.mbps,projection.tx.bytes*100*8/60/1e6);
  assert.ok(projection.rx.total>50 && projection.rx.total<51);
  const partial={tls:{rx:1234,tx:1200,handshakes:100}};
  assert.equal(normalize(partial,{}).loadBytes,0);
  assert.equal(normalize({...partial,prepared:100,setupBytes:2400},{}).loadBytes,34);
  assert.equal(normalize({...partial,prepared:100,setupBytes:2400},{}).handshakes,0);
});

test('guided comparison isolates setup and the capacity exercise keeps volume constant',()=>{
  const data=archive();
  const sample=(mode,id)=>data.results.find(r=>r.plan.mode===mode&&r.plan.profile===id&&r.plan.cipher==='AES');
  const {bytes}=require('../campaign');
  for(const id of [0,3]){
    const r=sample('keep',id);
    assert.equal(r.handshakes,0);
    assert.equal(sample('fresh',id).handshakes,r.ok);
    assert.equal(sample('storm',id).handshakes,data.settings.clients);
    assert.ok(bytes(r,'setup')>0);
  }
  assert.equal(bytes(sample('keep',0),'load'),bytes(sample('keep',3),'load'));
  assert.ok(bytes(sample('keep',0),'setup')<bytes(sample('keep',3),'setup'));
  const values={groupA:60,groupB:20,perA:1,perB:2,uplink:1000,usedRx:25,usedTx:40};
  for(const id of [1,2,3,5,6,7]){
    const normal=projectLink(data.AES,id,{...values,window:60});
    const burst=projectLink(data.AES,id,{...values,window:1});
    assert.equal(normal.sessions,burst.sessions);
    for(const dir of ['tx','rx']){
      assert.equal(normal[dir].bytes,burst[dir].bytes);
      assert.ok(Math.abs(normal[dir].mbps*60-burst[dir].mbps)<1e-8);
      assert.ok(burst[dir].total>normal[dir].total);
    }
    const idle=projectLink(data.AES,id,{...values,groupA:0,groupB:0,window:1});
    assert.equal(idle.sessions,0);
    assert.deepEqual([idle.tx.total,idle.rx.total],[40,25]);
  }
});

test('export unpacks, contains runnable code and no credentials',async t=>{
  const plan=validate({entry:'caddy',profile:7,upstream:0});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-export-test-'));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  const archive=await download(plan);
  execFileSync('tar',['-xzf','-','-C',dir],{input:archive});
  const names=fs.readdirSync(dir,{recursive:true});
  assert.ok(!names.some(n=>/private|\.key$|\.pem$/.test(n)));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'lab.json'))),plan);
  const config=JSON.parse(fs.readFileSync(path.join(dir,'compose.yaml')));
  assert.deepEqual(config.services.edge.ports,['127.0.0.1:18483:8443']);
  assert.ok(!config.services.api.ports);
  assert.match(fs.readFileSync(path.join(dir,'Caddyfile'),'utf8'),/require_and_verify/);
  execFileSync(process.execPath,['-e',"require('./app/bench');require('./app/service')"],{cwd:dir});
  execFileSync(process.execPath,['pki.js'],{cwd:dir});
  assert.ok(fs.existsSync(path.join(dir,'private','edge','server.key')));
  assert.deepEqual(Object.keys(projectFiles({...defaults,entry:'reference',database:false,clients:100})),['lab.json','README.md']);
});

test('fresh, keep-alive, WebSocket and burst on real hybrid mTLS',async t=>{
  const ctx={plan:validate({clients:4,seconds:1,rate:8,upstream:4}),target:'native'};
  t.after(()=>close(ctx));
  await deploy(ctx,()=>{});
  const noIdentity=await new Promise(resolve=>{
    const socket=tls.connect({host:'127.0.0.1',port:ctx.client.port,servername:'tlsbench.test',
      ca:fs.readFileSync(path.join(ctx.root,'private','client','server.ca')),ecdhCurve:'X25519MLKEM768',
      ciphers:'TLS_AES_128_GCM_SHA256',minVersion:'TLSv1.3'},()=>socket.write('GET / HTTP/1.1\r\nHost: tlsbench.test\r\n\r\n'));
    socket.once('data',()=>{socket.destroy();resolve(false);});
    socket.once('error',e=>resolve(/certificate required/i.test(e.message)));
    socket.setTimeout(3000,()=>{socket.destroy();resolve(false);});
  });
  assert.equal(noIdentity,true);
  for(const mode of ['fresh','keep','ws','storm']){
    const result=await measure({...ctx.plan,mode},ctx.client,()=>{},new AbortController().signal);
    assert.equal(result.errors+result.dropped,0,result.firstError);
    assert.equal(result.ok,mode==='storm'?4:8);
    assert.equal(result.handshakes,mode==='fresh'?8:mode==='storm'?4:0);
    if(mode==='ws')assert.equal(result.rx+result.tx,1440);
  }
  const controller=new AbortController();
  const work=measure({...ctx.plan,mode:'fresh'},ctx.client,()=>{},controller.signal);
  controller.abort();
  await assert.rejects(work,{name:'AbortError'});
});

test('local HTTP controller refuses foreign origins, serializes jobs and stops',async t=>{
  const server=studio(null);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.shutdown());
  const origin='http://127.0.0.1:'+server.address().port;
  const post=(path,body,from=origin)=>fetch(origin+'/api/'+path,{method:'POST',
    headers:{origin:from,'content-type':'application/json'},body:JSON.stringify(body)});
  const input={target:'native',plan:{entry:'direct',profile:0,database:false,seconds:20}};
  const check=await post('check',{});
  assert.equal(check.status,200);
  assert.equal(typeof (await check.json()).daemon,'boolean');
  const page=await (await fetch(origin)).text();
  assert.match(page,/id="tutorialSwitch"[^>]+role="switch"/);
  assert.match(page,/id="language" aria-label="{{app.language}}"/);
  const packs=await (await fetch(origin+'/api/languages')).json();
  assert.equal(packs.fr.messages['capacity.devices'],'Appareils externes · certificat client');
  assert.equal(packs.en.messages['capacity.devices'],'External devices · client certificates');
  for(const [,asset] of page.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css))"/g)){
    const res=await fetch(origin+asset);
    assert.equal(res.status,200,asset);
    assert.match(res.headers.get('content-type'),asset.endsWith('.js')?/javascript/:/css/);
    await res.text();
  }
  for(const entry of topology.dockerProxies)assert.equal((await post('run',{target:'native',plan:{entry}})).status,400);
  assert.equal((await post('run',input,'https://example.org')).status,403);
  assert.equal((await post('run',{...input,target:'anything'})).status,400);
  assert.equal((await post('run',input)).status,202);
  assert.equal((await post('run',input)).status,409);
  assert.equal((await post('stop',{})).status,202);
  for(let i=0;i<100;i++){
    const s=await (await fetch(origin+'/api/state')).json();
    if(!s.busy){
      assert.equal(s.steps.at(-1),'Essai interrompu');
      assert.equal(s.history.length,0);
      return;
    }
    await delay(100);
  }
  assert.fail('shutdown timeout');
});

test('campaign preserves per-link depth, splits batches, refuses failed pairs and has a classical fallback',()=>{
  const {pairs,groups,bytes}=require('../campaign');
  const input={entry:'nginx',gateway:true,sso:true,profiles:{login:0,oauth:7,kong:5,api:3},profile:4,upstream:0};
  const queue=plans(input,false,true);
  assert.equal(queue.length,8);
  assert.deepEqual(queue.slice(0,4).map(p=>p.mode),['fresh','keep','ws','storm']);
  assert.deepEqual(queue[3].profiles,{login:0,oauth:4,kong:4,api:0});
  assert.deepEqual(queue[7].profiles,input.profiles);
  assert.equal(plans({entry:'direct',profile:4},false,true)[4].profile,7);
  const rows=queue.map((plan,i)=>{
    const offered=plan.mode==='storm'?plan.clients:plan.seconds*plan.rate;
    return {plan,offered,ok:offered,users:plan.clients,variant:i<4?'A':'B',campaign:true,batch:'batch',
      rx:3,tx:2,authBytes:11,setupBytes:10,p95:3,handshakes:0,dropped:0,errors:0};
  });
  assert.equal(bytes(rows[0],'total'),26);
  assert.ok(pairs(rows).every(r=>r.status==='ok'));
  assert.equal(groups([...rows,{...rows[0],batch:'other'}]).size,2);
  rows[4].errors=1;rows[5].batch='other';rows[6].users=0;rows.pop();
  assert.deepEqual(pairs(rows).map(r=>r.status),['invalid','invalid','invalid','pending']);
});

test('eight real trials are saved as one report, with a guarded history reset',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-full-test-'));
  const store=path.join(dir,'.runs.json');
  const server=studio(store);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await server.shutdown();fs.rmSync(dir,{recursive:true,force:true});});
  const origin='http://127.0.0.1:'+server.address().port;
  const post=(route,body)=>fetch(origin+'/api/'+route,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
  const input={plan:{entry:'direct',clients:2,rate:6,seconds:1,frontend:false,database:false},campaign:true,target:'native'};
  assert.equal((await post('run',{...input,campaign:'true'})).status,400);
  assert.equal((await post('run',input)).status,202);
  const reset={scope:'history',confirm:'EFFACER'};
  assert.equal((await post('reset',reset)).status,409);
  for(let i=0;i<200;i++){
    const s=await (await fetch(origin+'/api/state')).json();
    if(!s.busy){
      assert.equal(s.error,null);
      assert.equal(s.history.length,8);
      assert.equal(require('../campaign').groups(s.history).size,1);
      assert.ok(require('../campaign').pairs(s.history).every(p=>p.status==='ok'));
      assert.deepEqual(JSON.parse(fs.readFileSync(store)),s.history);
      assert.equal((await post('reset',{scope:'history'})).status,400);
      assert.ok(fs.existsSync(store));
      assert.equal((await post('reset',reset)).status,200);
      assert.ok(!fs.existsSync(store));
      const clean=await (await fetch(origin+'/api/state')).json();
      assert.equal(clean.history.length,0);assert.equal(clean.current,null);
      return;
    }
    await delay(100);
  }
  assert.fail('campaign did not complete');
});

test('full reset removes only abandoned, marked directories of this installation',async t=>{
  const cleanup=require('../cleanup');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-reset-test-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const folder=()=>fs.mkdtempSync(path.join(tmp,'tls-studio-'));
  const abandoned=folder(),unmarked=folder(),live=folder(),remote=folder();
  for(const root of [abandoned,live,remote]){
    cleanup.mark({root,name:'tlsstudio-0123456789abcdef',target:root===remote?'ssh':'native'});
    const file=path.join(root,'.tls-studio-owner');
    if(root!==live)fs.writeFileSync(file,JSON.stringify({...JSON.parse(fs.readFileSync(file)),pid:2147483647}));
  }
  const result=await cleanup.clean(null,true,tmp);
  assert.equal(result.removed,1);
  assert.equal(result.remote.length,1);
  assert.ok(!fs.existsSync(abandoned)&&[remote,live,unmarked].every(f=>fs.existsSync(f)));
});
