'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {promisify} = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const {randomBytes} = require('node:crypto');
const {link} = require('./topology');

function openssl() {
  const git = path.join(process.env.ProgramFiles || '', 'Git', 'mingw64', 'bin', 'openssl.exe');
  return process.env.OPENSSL_BIN || (process.platform==='win32' && fs.existsSync(git) ? git : 'openssl');
}

// Each direction has its own trust anchor. Only the matching leaf key travels to a service.
async function issueLink(root, id, caller, receiver, goKeys) {
  const work = fs.mkdtempSync(path.join(root,'issuer-'));
  const server = path.join(root,receiver), client = path.join(root,caller);
  for (const folder of [server,client]) fs.mkdirSync(folder,{mode:0o700,recursive:true});
  async function run(...args) {
    try { await execFile(openssl(), args, {cwd:work, timeout:15000, windowsHide:true}); }
    catch (err) {
      if (err.code==='ENOENT') throw Error('OpenSSL introuvable. Définir OPENSSL_BIN ou installer OpenSSL 3.5+.');
      throw Error('Émission du certificat impossible. Vérifier OpenSSL 3.5+ et le profil sélectionné. '+(err.stderr||'').slice(-200));
    }
  }
  const pq = Boolean(id & 2);
  const generate = pq ? ['-algorithm','ML-DSA-65'] : ['-algorithm','EC','-pkeyopt','ec_paramgen_curve:P-256'];
  async function certificate(name, issuer, usage) {
    const attrs = usage
      ? ['basicConstraints=critical,CA:FALSE','keyUsage=critical,digitalSignature','extendedKeyUsage='+usage]
      : ['basicConstraints=critical,CA:TRUE','keyUsage=critical,keyCertSign,cRLSign'];
    if (usage==='serverAuth') attrs.push('subjectAltName=DNS:tlsbench.test');
    await run('genpkey',...generate,'-out',name+'.key');
    const req = ['req','-new','-key',name+'.key','-subj','/CN='+name];
    const validity = ['-days','7','-set_serial','0x'+randomBytes(16).toString('hex'),'-out',name+'.crt'];
    if (!issuer) {
      await run(...req,'-x509',...validity,...attrs.flatMap(a=>['-addext',a]));
    } else {
      await run(...req,'-out',name+'.csr');
      fs.writeFileSync(path.join(work,name+'.cnf'),attrs.join('\n')+'\n');
      await run('x509','-req','-in',name+'.csr','-CA',issuer+'.crt','-CAkey',issuer+'.key',
        '-extfile',name+'.cnf',...validity);
    }
  }
  try {
    for (const [role,usage,folder,peer] of [['server','serverAuth',server,client],['client','clientAuth',client,server]]) {
      const ca=role+'-root', inter=role+'-ca';
      await certificate(ca);
      if (id & 4) await certificate(inter,ca);
      await certificate(role,id & 4 ? inter : ca,usage);
      const read=name=>fs.readFileSync(path.join(work,name));
      fs.writeFileSync(path.join(peer,role+'.ca'),read(ca+'.crt'));
      const chain = [read(role+'.crt')];
      if (id & 4) chain.push(read(inter+'.crt'));
      fs.writeFileSync(path.join(folder,role+'.crt'),Buffer.concat(chain));
      const key=path.join(folder,role+'.key');
      if (pq && goKeys && (folder===path.join(root,'edge') || folder.startsWith(path.join(root,'edge')+path.sep))) {
        await run('pkey','-provparam','ml-dsa.output_formats=seed-only','-in',role+'.key','-out',key);
      } else fs.writeFileSync(key,read(role+'.key'),{mode:0o600});
    }
  } finally { fs.rmSync(work,{force:true,recursive:true}); }
}

async function prepare(root, plan, port=18483) {
  if (plan.entry==='reference') throw Error('Le parcours SSO utilise son propre générateur de certificats.');
  const edge=plan.entry!=='direct';
  await issueLink(root,plan.profile,'client',edge?'edge':'api',plan.entry==='caddy');
  if (!edge)return;
  const connect=(name,from,to)=>issueLink(root,link(plan,name),from,to,plan.entry==='caddy');
  if(plan.sso) {
    await connect('oauth','edge','oauth');
    await connect('login','edge/login','keycloak');
    await connect('redeem','oauth/redeem','keycloak/redeem');
    provisionRealm(root,plan.clients,port);
  }
  const from=plan.sso?'oauth':'edge';
  if(plan.gateway)await connect('kong',from,'kong');
  await connect('api',plan.gateway?'kong':from,'api');
  if(plan.entry==='haproxy'){
    for(const name of ['server','client',...(plan.sso?['login/client']:[])]){
      const base=path.join(root,'edge',name);
      fs.writeFileSync(base+'.pem',Buffer.concat(['.crt','.key'].map(ext=>fs.readFileSync(base+ext))),{mode:0o600});
    }
  }
}

function provisionRealm(root,count,port) {
  const secret=randomBytes(32).toString('hex');
  const accounts=Array.from({length:count},(_,i)=>({username:'client-'+i,password:randomBytes(24).toString('hex')}));
  const users=accounts.map(({username,password})=>({username,firstName:'Lab',lastName:username,enabled:true,
    email:username+'@tlsbench.test',emailVerified:true,credentials:[{type:'password',temporary:false,value:password}]}));
  const client={clientId:'tlsbench',protocol:'openid-connect',publicClient:false,secret,standardFlowEnabled:true,
    directAccessGrantsEnabled:false,redirectUris:['https://tlsbench.test:'+port+'/oauth2/callback'],
    attributes:{'pkce.code.challenge.method':'S256'},protocolMappers:[{name:'audience-banc',protocol:'openid-connect',
    protocolMapper:'oidc-audience-mapper',config:{'included.client.audience':'tlsbench','access.token.claim':'true'}}]};
  const realm={realm:'tlsbench',enabled:true,sslRequired:'all',accessTokenLifespan:1800,clients:[client],users};
  fs.writeFileSync(path.join(root,'client','accounts.json'),JSON.stringify(accounts),{mode:0o600});
  // Only these files are mounted individually for the non-root Keycloak and OAuth processes.
  for(const [name,value] of [['realm.json',JSON.stringify(realm)],['secret',secret],['cookie',randomBytes(16).toString('hex')]]){
    fs.writeFileSync(path.join(root,name),value,{mode:0o444});
    // WSL uses umask 077. These individual mounts must also be readable by the service UIDs.
    if(process.platform!=='win32')fs.chmodSync(path.join(root,name),0o444);
  }
}

if (require.main===module) {
  const dir=path.join(__dirname,'private');
  fs.mkdirSync(dir,{mode:0o700});
  prepare(dir,require('./lab.json'),require('./app/runtime.json').port).then(()=>console.log('PKI ready')).catch(err=>{
    fs.rmSync(dir,{recursive:true,force:true});
    console.error(err.message);
    process.exitCode=1;
  });
}
module.exports={prepare,openssl};
