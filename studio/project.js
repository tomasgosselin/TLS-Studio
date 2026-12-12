'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {promisify}=require('node:util');
const execFile=promisify(require('node:child_process').execFile);
const {profile,validate}=require('./plan');
const {addStack,kongConfig}=require('./stack');
const {edgeService,nginxConfig,haproxyConfig}=require('./proxies');
const nodeImage='node@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4';
const caddyImage='caddy@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0';

function caddyfile(plan) {
  const peer=(host,sub='')=>`reverse_proxy https://${host}:8443 {
      header_up -Authorization
      header_up -X-Forwarded-Access-Token
      header_up Host tlsbench.test
      transport http {
        versions 1.1
        tls_server_name tlsbench.test
        tls_trust_pool file /certs${sub}/server.ca
        tls_client_auth /certs${sub}/client.crt /certs${sub}/client.key
      }
    }`;
  return `{
  admin off
  auto_https off
  servers {
    protocols h1
  }
}
https://tlsbench.test:8443 {
  tls /certs/server.crt /certs/server.key {
    protocols tls1.3
    curves ${profile(plan.profile,plan.cipher).group.toLowerCase()}
    client_auth {
      mode require_and_verify
      trust_pool file /certs/client.ca
    }
  }
  ${plan.sso?`@identity path /realms/tlsbench/* /resources/*
  handle @identity {
    ${peer('keycloak','/login')}
  }
  handle {
    ${peer('oauth')}
  }`:peer(plan.gateway?'kong':'api')}
}
`;
}

function compose(plan,port) {
  const node=role=>({
    image:nodeImage,working_dir:'/srv',command:['node','service.js',role],
    volumes:['./app:/srv:ro','./private/'+role+':/certs:ro'],read_only:true
  });
  const services={api:node('api')};
  if(plan.entry==='node') services.edge=node('edge');
  if(plan.entry==='nginx'||plan.entry==='haproxy')services.edge=edgeService(plan.entry);
  if(plan.entry==='caddy') services.edge={
    image:caddyImage,volumes:['./Caddyfile:/etc/caddy/Caddyfile:ro','./private/edge:/certs:ro']
  };
  if(services.edge) services.edge.depends_on=['api'];
  (services.edge||services.api).ports=['127.0.0.1:'+port+':8443'];
  // The exported project can also run on hosts that have only Docker Compose.
  services.certs={profiles:['tools'],image:nodeImage,working_dir:'/lab',volumes:['./:/lab'],
    command:['sh','-ec','apk add --no-cache openssl >/dev/null && node pki.js']};
  services.bench={profiles:['tools'],image:nodeImage,working_dir:'/lab',read_only:true,
    network_mode:'service:'+(services.edge?'edge':'api'),
    volumes:['./app:/lab/app:ro','./run.js:/lab/run.js:ro','./lab.json:/lab/lab.json:ro','./private/client:/lab/private/client:ro'],
    command:['node','run.js','--in-network']};
  return addStack({services},plan,port,nodeImage);
}

function projectFiles(input,port=18483) {
  const plan=validate(input);
  const json=value=>JSON.stringify(value,null,2)+'\n';
  const files={'lab.json':json(plan)};
  if(plan.entry==='reference') {
    files['README.md']='# Parcours SSO de référence\n\nImporter lab.json dans un studio configuré pour une console externe compatible.\n';
    return files;
  }
  files['compose.yaml']=json(compose(plan,port));
  files['app/lab.json']=files['lab.json'];
  files['app/runtime.json']=json({port});
  if(plan.gateway&&!plan.sso)files['public/kong.json']=json(kongConfig());
  files['app/Dockerfile']='FROM '+nodeImage+'\nWORKDIR /srv\nCOPY . /srv\nCMD ["node", "service.js", "api"]\n';
  if(plan.entry==='caddy') files.Caddyfile=caddyfile(plan);
  if(plan.entry==='nginx')files['nginx.conf']=nginxConfig(plan);
  if(plan.entry==='haproxy')files['haproxy.cfg']=haproxyConfig(plan);
  files['.gitignore']='private/\n';
  files['start.sh']=`#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -d private ]; then
  docker compose --profile tools run --rm --no-deps certs
fi
docker compose up -d
docker compose --profile tools run --rm --no-deps bench
`;
  files['start.cmd']=`@echo off
setlocal
pushd "%~dp0" || exit /b 1
if not exist "private\\client\\client.key" (
  docker compose --profile tools run --rm --no-deps certs
  if errorlevel 1 goto failed
)
docker compose up -d
if errorlevel 1 goto failed
docker compose --profile tools run --rm --no-deps bench
if errorlevel 1 goto failed
echo Pour arreter ce projet, lancer docker compose down --volumes dans ce dossier.
popd
pause
exit /b 0
:failed
popd
pause
exit /b 1
`.replaceAll('\n','\r\n');
  files['README.md']=`# TLS Studio · laboratoire autonome

## Avec Docker Compose v2 uniquement

Depuis un dossier vide, extraire le projet. Ouvrir start.cmd sur Windows ou exécuter \`sh start.sh\` sur Linux et macOS. Le premier lancement télécharge les images et OpenSSL. Le conteneur de charge partage le réseau du service d’entrée. Les latences excluent le LAN. Attention, ces scripts laissent les services actifs pour permettre de rejouer les essais. Lancer \`docker compose down --volumes\` pour arrêter le projet et supprimer ses volumes. Les clés locales dans private sont à retirer après l’expérience.

## Avec le générateur sur l’hôte

Prévoir Docker Compose v2, Node.js 24 avec support ML-DSA et OpenSSL 3.5+ (OPENSSL_BIN permet de choisir le binaire). Le projet inclut la bibliothèque ws et sa licence.

1. Exécuter \`node pki.js\` ici pour générer les identités locales valables sept jours.
2. Exécuter \`docker compose up -d\`. Le service écoute sur 127.0.0.1:${port}.
3. Exécuter \`node run.js\` pour valider l'écho HTTP et WebSocket et mesurer le scénario de lab.json. Les résultats JSON couvrent le premier lien TLS, en octets.
4. Exécuter \`docker compose down --volumes\` pour arrêter le projet.

Les services Node montent le dossier app en lecture seule. Le Dockerfile inclus permet aussi de construire une image autonome. Les autorités et clés du dossier private sont locales à cette expérience. Pour renouveler les certificats, arrêter le projet puis générer un nouveau dossier depuis une copie propre de l'archive.
`;
  files['run.js']=`const {probe,client,measure}=require('./app/bench');
const plan=require('./app/plan').validate(require('./lab.json'));
const target=client(plan,require('node:path').join(__dirname,'private'),${port});
if(process.argv.includes('--in-network'))target.dialPort=8443;
(async()=>{
  for(let i=0;;i++) {
    try {await probe(target);break;}
    catch(e){if(i>=60)throw e;await new Promise(r=>setTimeout(r,500));}
  }
  const result=await measure(plan,target,()=>{},new AbortController().signal);
  console.log(JSON.stringify(result,null,2));
  if (result.errors || result.dropped) process.exitCode=1;
})().catch(err=>{console.error(err.message);process.exitCode=1;});
`;
  const source=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  files['pki.js']=source('pki.js').replace("require('./topology')","require('./app/topology')");
  for(const name of ['plan.js','service.js','front.html','bench.js','topology.js','stack.js','bridge.js']) files['app/'+name]=source(name);
  files['app/session.cjs']=source('../tlsbench/session.cjs');
  files['app/wire.cjs']=source('../tlsbench/wire.cjs');
  files['app/bench.js']=files['app/bench.js'].replace('../tlsbench/wire.cjs','./wire.cjs');
  files['app/bench.js']=files['app/bench.js'].replace('../tlsbench/session.cjs','./session.cjs');
  const wsRoot=path.dirname(require.resolve('ws'));
  for(const item of ['LICENSE','package.json','index.js',...fs.readdirSync(path.join(wsRoot,'lib')).filter(n=>n.endsWith('.js')).map(n=>'lib/'+n)]) {
    files['app/node_modules/ws/'+item]=fs.readFileSync(path.join(wsRoot,item),'utf8');
  }
  return files;
}

function writeProject(dir,files) {
  for(const [name,content] of Object.entries(files)){
    const dest=path.join(dir,name);
    fs.mkdirSync(path.dirname(dest),{recursive:true,mode:0o700});
    fs.writeFileSync(dest,content,{mode:0o600});
    if(name.startsWith('public/')) {
      fs.chmodSync(path.dirname(dest),0o755);
      fs.chmodSync(dest,0o444);
    }
  }
}

async function archive(dir,items=['.']) {
  const {stdout}=await execFile('tar',['-czf','-','-C',dir,...items],{
    windowsHide:true,encoding:'buffer',maxBuffer:5*1024*1024,timeout:20000
  });
  return stdout;
}
async function download(plan) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'tls-studio-export-'));
  try {writeProject(root,projectFiles(plan));return await archive(root);}
  finally {fs.rmSync(root,{recursive:true,force:true});}
}
module.exports={compose,caddyfile,projectFiles,writeProject,download,archive};
