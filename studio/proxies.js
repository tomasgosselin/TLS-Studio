'use strict';
const {profile}=require('./plan');
const {link}=require('./topology');

const images={
  nginx:'nginx@sha256:f0727776f9401cbf050049551a438f4a5343b007220b14c9432af54a0bb9a849',
  haproxy:'haproxy@sha256:eafff59d618230cbbfac285637a1d4e8320b44f36d5fafde41926e86b2bb126e'
};
function edgeService(entry){
  // The masters read the private bind mounts before dropping privileges.
  const nginx=entry==='nginx';
  return {image:images[entry],...(nginx?{}:{user:'0:0'}),
    volumes:['./private/edge:/certs:ro',nginx?'./nginx.conf:/etc/nginx/nginx.conf:ro':
      './haproxy.cfg:/usr/local/etc/haproxy/haproxy.cfg:ro']};
}

function targets(plan){
  const next=plan.sso?'oauth':plan.gateway?'kong':'api';
  const peer=(host,key,folder)=>({host,dir:'/certs'+folder,...profile(link(plan,key),plan.cipher)});
  return [peer(next,next,''),...(plan.sso?[peer('keycloak','login','/login')]:[])];
}

function nginxConfig(plan){
  const edge=profile(plan.profile,plan.cipher),upstreams=targets(plan);
  const peer=({host,dir,group,suite})=>`
    location ${host==='keycloak'?'~ ^/(realms/tlsbench/|resources/)':'/'} {
      proxy_pass https://${host}_pool;
      proxy_ssl_name tlsbench.test;
      proxy_ssl_server_name on;
      proxy_ssl_protocols TLSv1.3;
      proxy_ssl_conf_command Groups ${group};
      proxy_ssl_conf_command Ciphersuites ${suite};
      proxy_ssl_certificate ${dir}/client.crt;
      proxy_ssl_certificate_key ${dir}/client.key;
      proxy_ssl_trusted_certificate ${dir}/server.ca;
      proxy_ssl_verify on;
      proxy_ssl_verify_depth 3;
    }`;
  return `user nginx;
worker_processes 2;
events { worker_connections 2048; }
http {
  access_log off;
  error_log /dev/stderr crit;
  map $http_upgrade $connection_upgrade { default upgrade; '' ''; }
  ${upstreams.map(({host})=>'upstream '+host+'_pool { server '+host+':8443; keepalive 128; }').join('\n  ')}
  server {
    listen 8443 ssl;
    server_name tlsbench.test;
    ssl_protocols TLSv1.3;
    ssl_ecdh_curve ${edge.group};
    ssl_conf_command Ciphersuites ${edge.suite};
    ssl_certificate /certs/server.crt;
    ssl_certificate_key /certs/server.key;
    ssl_client_certificate /certs/client.ca;
    ssl_verify_client on;
    ssl_verify_depth 3;
    ssl_session_tickets off;
    proxy_http_version 1.1;
    proxy_read_timeout 90s;
    proxy_set_header Host tlsbench.test;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Authorization "";
    proxy_set_header X-Forwarded-Access-Token "";
    ${upstreams.map(peer).join('\n')}
  }
}
`;
}

function haproxyConfig(plan){
  const edge=profile(plan.profile,plan.cipher),upstreams=targets(plan);
  const peer=({host,dir,group,suite})=>`backend ${host}_pool
  server peer ${host}:8443 ssl ssl-min-ver TLSv1.3 curves ${group} ciphersuites ${suite} crt ${dir}/client.pem ca-file ${dir}/server.ca verify required sni str(tlsbench.test) verifyhost tlsbench.test`;
  return `global
  user haproxy
  group haproxy
  nbthread 2
defaults
  mode http
  timeout connect 5s
  timeout client 90s
  timeout server 90s
  timeout tunnel 90s

frontend lab
  bind :8443 ssl ssl-min-ver TLSv1.3 curves ${edge.group} ciphersuites ${edge.suite} crt /certs/server.pem ca-file /certs/client.ca verify required
  http-request del-header Authorization
  http-request del-header X-Forwarded-Access-Token
  http-request set-header Host tlsbench.test
  ${plan.sso?'use_backend keycloak_pool if { path_beg /realms/tlsbench/ /resources/ }\n  ':''}default_backend ${upstreams[0].host}_pool

${upstreams.map(peer).join('\n\n')}
`;
}

module.exports={edgeService,nginxConfig,haproxyConfig};
