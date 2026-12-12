'use strict';
const tls = require('node:tls');
const net = require('node:net');
const https = require('node:https');
const { Duplex } = require('node:stream');

const counters = () => ({rx: 0, tx: 0, handshakes: 0, active: 0, peak: 0});

class BenchAgent extends https.Agent {
  constructor(profile, count = counters(), keepAlive = true) {
    super({keepAlive, maxSockets: 1, maxCachedSessions: 0});
    this.profile = profile;
    this.count = count;
    this.openSockets = new Set();
  }
  createConnection() {
    const profile = this.profile, c = this.count;
    const raw = net.connect(profile.dialPort??profile.port, profile.address);
    raw.setNoDelay(true);
    const wire = new Duplex({
      read() { raw.resume(); },
      write(chunk, enc, done) { c.tx += chunk.length; raw.write(chunk, done); },
      final(done) { raw.end(done); },
      destroy(err, done) { raw.destroy(); done(err); }
    });
    raw.on('data', chunk => { c.rx += chunk.length; if (!wire.push(chunk)) raw.pause(); });
    raw.on('end', () => wire.push(null));
    raw.on('error', err => wire.destroy(err));
    raw.on('close', () => wire.destroy());
    const conn = tls.connect({socket: wire, servername: 'tlsbench.test', secureContext: profile.context,
      ALPNProtocols: ['http/1.1']});
    this.openSockets.add(conn);
    let up = false;
    conn.once('secureConnect', () => {
      if (!conn.authorized || conn.isSessionReused() || conn.getCipher().name !== profile.suite) {
        conn.destroy(Error('Profil TLS inattendu')); return;
      }
      up = true;
      c.handshakes++; c.active++; c.peak = Math.max(c.peak, c.active);
    });
    conn.once('close', () => { if (up) c.active--; this.openSockets.delete(conn); raw.destroy(); });
    return conn;
  }
  destroy() {
    for (const conn of this.openSockets) conn.destroy();
    super.destroy();
  }
}

function credentials(token) {
  if (!token) return {};
  return typeof token === 'string' ? {Authorization:'Bearer ' + token} : {Cookie:token.cookie};
}

function request(agent, route, {token, cookie, body, type, close, probe} = {}) {
  return new Promise((resolve, reject) => {
    const headers = credentials(token);
    if (probe) headers['X-Bench-Probe'] = '1';
    if (cookie) headers.Cookie = cookie;
    if (body) { headers['Content-Length'] = body.length; headers['Content-Type'] = type || 'application/octet-stream'; }
    if (close) headers.Connection = 'close';
    const req = https.request({host: 'tlsbench.test', port: agent.profile.port, path: route,
      method: body ? 'POST' : 'GET', agent, headers}, res => {
      const chunks = [];
      res.on('data', b => chunks.push(b));
      res.on('error', reject);
      res.on('end', () => resolve({status: res.statusCode, data: Buffer.concat(chunks), headers:res.headers}));
    });
    const timeout = setTimeout(() => req.destroy(Error('Délai HTTP dépassé')), 10000);
    req.once('close', () => clearTimeout(timeout));
    req.once('error', reject);
    req.end(body);
  });
}


function connectWS(agent, token) {
  return new Promise((resolve, reject) => {
    const ws = new agent.profile.WebSocket('wss://tlsbench.test:' + agent.profile.port + '/api/ws', {
      agent, headers: credentials(token), handshakeTimeout: 10000, perMessageDeflate: false});
    ws.on('error', () => {});
    ws.once('error', reject);
    ws.once('open', () => resolve(ws));
  });
}

function exchange(ws, payload) {
  return new Promise((resolve, reject) => {
    const finish = err => {
      clearTimeout(timer);
      ws.off('message', check); ws.off('close', closed); ws.off('error', finish);
      if (err) reject(err); else resolve();
    };
    const check = (data, binary) => finish(binary && data.equals(payload) ? null : Error('Écho WebSocket incorrect'));
    const closed = () => finish(Error('WebSocket fermé'));
    const timer = setTimeout(() => { finish(Error('Délai WebSocket dépassé')); ws.terminate(); }, 10000);
    ws.once('message', check); ws.once('error', finish); ws.once('close', closed);
    ws.send(payload, err => { if (err) finish(err); });
  });
}


module.exports = {counters, BenchAgent, request, connectWS, exchange};
