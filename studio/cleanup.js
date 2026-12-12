'use strict';
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {promisify}=require('node:util');
const execFile=promisify(require('node:child_process').execFile);
const marker='.tls-studio-owner';
function mark(ctx){
  fs.writeFileSync(path.join(ctx.root,marker),JSON.stringify({name:ctx.name,pid:process.pid,
    studio:__dirname,target:ctx.target}),{mode:0o600,flag:'wx'});
}
function candidates(tmp=os.tmpdir(),studio=__dirname){
  const root=fs.realpathSync(tmp);
  const items=[];
  for(const entry of fs.readdirSync(root,{withFileTypes:true})){
    if(!entry.isDirectory()||!/^tls-studio-[A-Za-z0-9]{6}$/.test(entry.name))continue;
    const dir=path.join(root,entry.name),file=path.join(dir,marker);
    try{
      const meta=fs.lstatSync(file);
      if(!meta.isFile()||meta.size>4096||fs.realpathSync(dir)!==dir)continue;
      if(process.getuid&&[meta,fs.statSync(dir)].some(s=>s.uid!==process.getuid()))continue;
      const item=JSON.parse(fs.readFileSync(file,'utf8'));
      if(item.studio!==studio||!/^tlsstudio-[a-f0-9]{16}$/.test(item.name)||!Number.isSafeInteger(item.pid)||item.pid<=0)continue;
      if(!['native','docker','ssh'].includes(item.target))continue;
      try{process.kill(item.pid,0);continue;}catch(e){if(e.code!=='ESRCH')continue;}
      items.push({...item,dir});
    }catch{ /* Unknown or incomplete markers never authorize deletion. */ }
  }
  return items;
}
async function docker(...args){
  const r=await execFile('docker',args,{timeout:60000,windowsHide:true});
  return r.stdout.trim();
}
async function localDocker(){
  const endpoint=process.env.DOCKER_HOST||await docker('context','inspect','--format','{{.Endpoints.docker.Host}}');
  if(!/^(unix|npipe):\/\//.test(endpoint)||process.env.DOCKER_CONTEXT)throw Error('Sélectionne un moteur Docker local avant de nettoyer.');
}
async function clearProject(item){
  await localDocker();
  const filter='label=com.docker.compose.project='+item.name;
  // Never run a Compose file from a leftover or user-writable directory.
  for(const [kind,args,remove] of [
    ['container',['ls','-aq'],['rm','-f']],['network',['ls','-q'],['rm']],['volume',['ls','-q'],['rm']]
  ]){
    const ids=(await docker(kind,...args,'--filter',filter)).split(/\s+/).filter(Boolean);
    if(ids.length)await docker(kind,...remove,...ids);
  }
}
async function clean(store,full,tmp,studio){
  let removed=0;
  const remote=[];
  if(full)for(const item of candidates(tmp,studio)){
    if(item.target==='ssh'){remote.push(item.name);continue;}
    if(item.target==='docker')await clearProject(item);
    if(fs.realpathSync(item.dir)!==item.dir)throw Error('Le chemin temporaire a changé.');
    fs.rmSync(item.dir,{recursive:true,force:true});
    removed++;
  }
  if(store)for(const file of [store+'.tmp',store])fs.rmSync(file,{force:true});
  return {removed,remote};
}
const instance=store=>require('node:crypto').createHash('sha256').update(path.resolve(store)).digest('hex');
module.exports={clean,mark,candidates,localDocker,docker,instance};
