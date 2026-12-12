'use strict';
const topology=require('./topology');

const defaults = {
  version: 1, entry: 'node', database: true, profile: 3, upstream: 3, cipher: 'AES',
  mode: 'keep', clients: 20, rate: 100, seconds: 5, bytes: 64
};

function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Plan de laboratoire invalide');
  for (const key of Object.keys(input)) {
    if (!Object.hasOwn(defaults,key) && !['sso','frontend','gateway','sessionStore','layout','profiles'].includes(key)) throw Error('Option inconnue dans le plan');
  }
  const plan = {...defaults, ...input};
  const ranges = {profile:[0,7], upstream:[0,7], clients:[1,100], rate:[1,200], seconds:[1,60], bytes:[4,4096]};
  for (const [field,[min,max]] of Object.entries(ranges)) {
    if (!Number.isInteger(plan[field]) || plan[field]<min || plan[field]>max) {
      throw Error(field+' doit être un entier de '+min+' à '+max);
    }
  }
  if (plan.version !== 1 || typeof plan.database !== 'boolean' ||
      !['direct',...topology.proxies,'reference'].includes(plan.entry) ||
      !['fresh','keep','ws','storm'].includes(plan.mode) ||
      !['AES','CHACHA'].includes(plan.cipher)) throw Error('Configuration incompatible avec ce studio');
  if (plan.entry==='reference' && (plan.clients!==100 || plan.rate!==100 || plan.database ||
      ![5,10,30,60].includes(plan.seconds) || ![64,1024].includes(plan.bytes) || plan.upstream!==plan.profile)) {
    throw Error('La référence impose 100 clients, 100 échanges/s et un profil commun.');
  }
  topology.validate(plan);
  return plan;
}

function profile(id, cipher) {
  return {
    id, group:id & 1 ? 'X25519MLKEM768' : 'X25519',
    signature:id & 2 ? 'ML-DSA-65' : 'ECDSA P-256',
    sigalgs:id & 2 ? 'mldsa65' : 'ecdsa_secp256r1_sha256',
    suite:cipher === 'AES' ? 'TLS_AES_128_GCM_SHA256' : 'TLS_CHACHA20_POLY1305_SHA256',
    depth:id >> 2
  };
}

module.exports = {defaults, validate, profile};
