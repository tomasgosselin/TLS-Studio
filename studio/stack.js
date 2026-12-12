'use strict';
const keycloakImage='quay.io/keycloak/keycloak@sha256:b12c63c23040beff917078db3d32acfefae21383dc96362cd4b47dd7a9e3ec43';
const oauthImage='quay.io/oauth2-proxy/oauth2-proxy@sha256:c3415e8660af553f5e18f5d90db050614c02493c0ac6260ac59442f6d9b12048';
const kongImage='kong@sha256:68befe568d7fa6b97106cce18c619659529a065c6ae9d7717b77e906bf216e9e';
const redisImage='redis@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe';
const valkeyImage='valkey/valkey@sha256:bed06242130285d540e3ab29a3a4128b72a05aeef0753d89320d5c1bd9a3998f';

function kongConfig(issuer,publicKey){
  const config={_format_version:'3.0',services:[{name:'api',url:'http://127.0.0.1:26000',
    routes:[{name:'echo',paths:['/front/','/api/'],strip_path:false}]}]};
  if(publicKey){
    config.consumers=[{username:'realm-tlsbench',jwt_secrets:[{key:issuer,algorithm:'RS256',
      rsa_public_key:publicKey,secret:require('node:crypto').randomBytes(24).toString('hex')}]}];
    config.plugins=[{name:'jwt',config:{claims_to_verify:['exp'],uri_param_names:[],cookie_names:[],
      header_names:['x-forwarded-access-token']}}];
  }
  return config;
}

function addStack(model,p,port,image){
  const s=model.services, origin='https://tlsbench.test:'+port,issuer=origin+'/realms/tlsbench';
  const idp='/realms/tlsbench/protocol/openid-connect',channel='http://127.0.0.1:27000'+idp;
  const bridge=(role,extra=[])=>({
    image,network_mode:'service:'+role,working_dir:'/srv',command:['node','bridge.js',role],
    volumes:['./app:/srv:ro','./private/'+role+':/certs:ro',...extra],read_only:true
  });
  const ready={'keycloak-mtls':{condition:'service_healthy'}};
  if(p.sso){
    model.volumes={signing:{},tickets:{}};
    s.keycloak={image:keycloakImage,environment:{JAVA_OPTS_KC_HEAP:'-Xms64m -Xmx256m',JAVA_OPTS_APPEND:'-XX:ActiveProcessorCount=2'},
      volumes:['./private/realm.json:/opt/keycloak/data/import/tlsbench-realm.json:ro'],
      command:['start','--import-realm','--db=dev-file','--cache=local','--http-enabled=true',
        '--http-host=127.0.0.1','--http-port=8080','--proxy-headers=xforwarded','--hostname=tlsbench.test']};
    s['keycloak-mtls']={...bridge('keycloak',['signing:/signing']),
      healthcheck:{test:['CMD','test','-e','/tmp/ready'],interval:'2s',timeout:'3s',retries:105},tmpfs:['/tmp']};
    const store=p.sessionStore??'redis';
    s[store]={image:store==='valkey'?valkeyImage:redisImage,network_mode:'none',volumes:['tickets:/data'],
      command:[store+'-server','--port','0','--unixsocket','/data/redis.sock','--unixsocketperm','777','--save','','--appendonly','no']};
    s.oauth={image:oauthImage,user:'65532:65532',environment:{GOMAXPROCS:'2'},
      depends_on:{...ready,[store]:{condition:'service_started'}},
      volumes:['tickets:/store','signing:/signing:ro','./private/cookie:/auth/cookie:ro','./private/secret:/auth/secret:ro'],
      command:['--http-address=127.0.0.1:4200','--provider=oidc','--client-id=tlsbench','--client-secret-file=/auth/secret',
        '--cookie-secret-file=/auth/cookie','--cookie-name=__Host-bench0','--cookie-secure=true','--cookie-httponly=true',
        '--cookie-samesite=lax','--session-store-type=redis','--redis-connection-url=unix:///store/redis.sock',
        '--email-domain=tlsbench.test','--oidc-issuer-url='+issuer,'--skip-oidc-discovery=true',
        '--oidc-public-key-file=/signing/jwt.pem','--login-url='+origin+idp+'/auth','--redeem-url='+channel+'/token',
        '--profile-url='+channel+'/userinfo','--redirect-url='+origin+'/oauth2/callback','--code-challenge-method=S256',
        '--scope=openid email profile','--skip-provider-button=true','--reverse-proxy=true','--pass-access-token=true',
        '--pass-basic-auth=false','--upstream=http://127.0.0.1:26000/','--api-route=^/api/','--request-logging=false','--auth-logging=false']};
    s['oauth-mtls']=bridge('oauth');
    s.edge.depends_on.push('oauth-mtls');
  }
  if(p.gateway){
    s.kong={image:kongImage,user:'1000:1000',volumes:[p.sso?'signing:/signing:ro':'./public:/signing:ro'],
      ...(p.sso?{depends_on:ready}:{}),environment:{KONG_PREFIX:'/tmp/tlsbench-kong',KONG_DATABASE:'off',
        KONG_DECLARATIVE_CONFIG:'/signing/kong.json',KONG_ADMIN_LISTEN:'off',KONG_ADMIN_GUI_LISTEN:'off',KONG_STATUS_LISTEN:'off',
        KONG_PROXY_LISTEN:'127.0.0.1:8000',KONG_NGINX_WORKER_PROCESSES:'1',KONG_ANONYMOUS_REPORTS:'off',KONG_PROXY_ACCESS_LOG:'off'}};
    s['kong-mtls']=bridge('kong');
    s.edge.depends_on.push('kong-mtls');
  }
  return model;
}
module.exports={addStack,kongConfig};
