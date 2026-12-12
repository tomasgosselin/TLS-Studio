'use strict';

// Each synthetic browser owns its cookies, including the Keycloak and OAuth CSRF cookies.
async function browserLogin(agent, account, request, onProof) {
  const origin = 'https://tlsbench.test:' + agent.profile.port;
  const jar = new Map(), trace = [];
  const sessionName = '__Host-bench' + agent.profile.lane;
  const decode = s => s.replace(/&amp;/g, '&').replace(/&#x3d;/gi,'=');
  function local(target, base = origin) {
    const url = new URL(target, base);
    if (url.origin !== origin || url.username || url.password) throw Error('Origine OIDC inattendue');
    return url;
  }
  function cookieHeader(path) {
    return [...jar.values()].filter(c => path === c.path || path.startsWith(c.path.endsWith('/') ? c.path : c.path+'/'))
      .sort((a,b)=>b.path.length-a.path.length).map(c=>c.pair).join('; ');
  }
  function saveCookies(lines, url) {
    for (const line of lines || []) {
      const [pair,...attrs] = line.split(';').map(s=>s.trim());
      const split = pair.indexOf('='), name = pair.slice(0,split);
      if (split <= 0) throw Error('Cookie mal formé');
      const flags = new Map(attrs.map(s=>{const i=s.indexOf('=');return i<0?[s.toLowerCase(),true]:[s.slice(0,i).toLowerCase(),s.slice(i+1)];}));
      if (flags.has('domain') && String(flags.get('domain')).replace(/^\./,'') !== url.hostname) continue;
      const path = flags.get('path') || url.pathname.slice(0,url.pathname.lastIndexOf('/')) || '/';
      if (name === sessionName && (!flags.has('secure') || !flags.has('httponly') || path !== '/' || flags.has('domain'))) throw Error('Attributs du cookie de session inattendus');
      const key = name+' '+path;
      if (Number(flags.get('max-age')) <= 0 || Date.parse(flags.get('expires')) <= Date.now()) jar.delete(key);
      else jar.set(key,{name,path,pair});
    }
  }
  let url = local('/front/'), body, submitted=false, callback=false, pkce=false;
  for (let step=0; step<14; step++) {
    const res = await request(agent,url.pathname+url.search,{cookie:cookieHeader(url.pathname),body,
      type:'application/x-www-form-urlencoded',probe:Boolean(onProof)});
    saveCookies(res.headers['set-cookie'],url);
    const stepProof = {path:url.pathname,status:res.status};
    if (onProof && res.headers['x-mesh-keycloak']) stepProof.keycloak = res.headers['x-mesh-keycloak'];
    trace.push(stepProof);
    if (url.pathname === '/oauth2/callback') {
      callback = submitted && url.searchParams.has('state') && url.searchParams.has('code') &&
        [...jar.values()].some(c=>c.name === sessionName);
    }
    if ([301,302,303,307,308].includes(res.status) && res.headers.location) {
      url = local(res.headers.location,url);
      if (url.pathname.endsWith('/protocol/openid-connect/auth')) {
        pkce = url.searchParams.get('response_type') === 'code' && url.searchParams.get('code_challenge_method') === 'S256'
          && Boolean(url.searchParams.get('state')) && Boolean(url.searchParams.get('code_challenge'));
      }
      if (res.status!==307 && res.status!==308) body=undefined;
      continue;
    }
    if (res.status === 200 && url.pathname.endsWith('/protocol/openid-connect/auth') && !submitted) {
      const form = res.data.toString().match(/<form\b[^>]*\baction=["']([^"']+)["'][^>]*>/i);
      if (!pkce || !form) throw Error('Formulaire Keycloak ou PKCE absent');
      url = local(decode(form[1]),url);
      if (!url.pathname.endsWith('/login-actions/authenticate')) throw Error('Destination du formulaire inattendue');
      body = Buffer.from(new URLSearchParams({username:account.username,password:account.password,credentialId:''}).toString());
      submitted=true;
      continue;
    }
    if (res.status===200 && url.pathname==='/front/' && callback && res.data.includes('Session du banc TLS')) {
      if (onProof) onProof({trace, cookieName:sessionName, pkce, headers:res.headers});
      return {cookie:cookieHeader('/api/echo')};
    }
    throw Error('Session navigateur interrompue · '+trace.map(s=>s.path+' '+s.status).join(' → ')+
      (res.headers['www-authenticate']?' · '+res.headers['www-authenticate'].split(' ')[0]:''));
  }
  throw Error('Trop de redirections OIDC');
}
module.exports = {browserLogin};
