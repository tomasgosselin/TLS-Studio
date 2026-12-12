'use strict';
// A single compatibility model drives the editor, the importer and the generated PKI.
const topology=(()=>{
  const catalog={
    client:['Clients','Générateur de charge','client',0],
    node:['Proxy Node.js','Proxy local','proxy',1],
    caddy:['Caddy','Proxy Docker','proxy',1],
    nginx:['NGINX','Proxy Docker','proxy',1],
    haproxy:['HAProxy','Proxy Docker','proxy',1],
    oauth:['OAuth2 Proxy','Session OIDC','lock',2],
    keycloak:['Keycloak','Identités et PKCE','proxy',3],
    redis:['Redis','Tickets de session','db',4],
    valkey:['Valkey','Tickets de session','db',4],
    kong:['Kong','Passerelle API','network',0],
    api:['API Node.js','REST et WebSocket','api',2],
    front:['Front web','Page HTML de l’API','blocks',0],
    sqlite:['SQLite','Compteurs en RAM','db',3]
  };
  const dockerProxies=['caddy','nginx','haproxy'];
  const proxies=['node',...dockerProxies], stores=['redis','valkey'];
  const presets={
    local:['client','node','api','front','sqlite'],
    direct:['client','api'],
    caddy:['client','caddy','api','front'],
    gateway:['client','caddy','kong','api','front'],
    complete:['client','haproxy','oauth','keycloak','valkey','kong','api','front'],
    nginx:['client','nginx','oauth','keycloak','valkey','api','front'],
    haproxy:['client','haproxy','kong','api','front'],
    empty:[]
  };
  function nodes(p){
    if(p.entry==='reference')return ['client','api'];
    return ['client',...(p.entry==='direct'?[]:[p.entry]),...(p.sso?['oauth','keycloak',p.sessionStore??'redis']:[]),
      ...(p.gateway?['kong']:[]),'api',...(p.frontend===false?[]:['front']),...(p.database?['sqlite']:[])];
  }
  function inspect(ids){
    const has=id=>ids.includes(id);
    const auth=['oauth','keycloak',...stores].some(has);
    const proxy=proxies.find(has),store=stores.find(has);
    const required=['client','api'];
    if((auth||has('kong'))&&!dockerProxies.some(has))required.push('nginx');
    if(auth)required.push('oauth','keycloak',store??'redis','front');
    const missing=required.filter(k=>!has(k));
    const conflict=has('node')&&(dockerProxies.some(has)||auth||has('kong'));
    const issues=[];
    if(missing.length)issues.push('À ajouter · '+missing.map(k=>catalog[k][0]).join(', '));
    if(conflict)issues.push('Choisis Caddy, NGINX ou HAProxy pour ce parcours.');
    const route=['client',...proxies,'oauth','kong','api'].filter(has);
    const edges=[];
    function edge(a,b,k){if(has(a)&&has(b))edges.push([a,b,k]);}
    for(let i=1;i<route.length;i++)edge(route[i-1],route[i],i===1?'profile':route[i]);
    edge(proxy,'keycloak','login');
    edge('oauth','keycloak','redeem');
    edge('oauth',store,null);
    edge('api','sqlite',null);
    edge('api','front',null);
    return {issues,missing,edges,conflict,route,config:{entry:proxy??'direct',...(store?{sessionStore:store}:{}),
      database:has('sqlite'),frontend:has('front'),sso:auth,gateway:has('kong')}};
  }
  function validate(plan){
    for(const k of ['frontend','sso','gateway']) if(k in plan && typeof plan[k]!=='boolean') throw Error('Option invalide · '+k);
    if((plan.gateway||plan.sso)&&!dockerProxies.includes(plan.entry))throw Error('Kong et le SSO nécessitent Caddy, NGINX ou HAProxy.');
    if('sessionStore' in plan&&(!plan.sso||!stores.includes(plan.sessionStore)))throw Error('Stockage de session incompatible avec ce plan.');
    if((plan.sso||plan.entry==='reference')&&plan.frontend===false)throw Error('Le parcours de connexion nécessite le front.');
    const ids=nodes(plan);
    const keys=inspect(ids).edges.map(e=>e[2]).filter(k=>k&&k!=='profile');
    for(const key of ['layout','profiles']){
      if(!(key in plan))continue;
      const obj=plan[key];
      if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('Format invalide · '+key);
      for(const [k,v] of Object.entries(obj)){
        const valid=key==='layout'?ids.includes(k)&&Array.isArray(v)&&v.length===2&&v.every(n=>Number.isFinite(n)&&n>=0&&n<=1):
          plan.entry!=='reference'&&keys.includes(k)&&Number.isInteger(v)&&v>=0&&v<=7;
        if(!valid)throw Error('Choix invalide · '+key);
      }
    }
  }
  const link=(p,k)=>k==='profile'?p.profile:p.profiles?.[k]??p.upstream;
  return {catalog,presets,nodes,inspect,validate,link,proxies,stores,dockerProxies};
})();
if(typeof module!=='undefined')module.exports=topology;
