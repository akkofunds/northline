// Multiplayer: Node room servers (HTTP polling, shared traffic) or PeerJS
// private rooms where the host runs traffic. Players are non-colliding ghosts.
const num = (v, lo, hi, d = 0) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
export function sanitizePlayer(m, id, name) {
  return {
    id, name: String(name || 'Driver').slice(0, 18), x: num(m.x, -2e5, 2e5), z: num(m.z, -2e5, 2e5), s: num(m.s, 0, 2e5), d: num(m.d, -500, 500),
    vs: num(m.vs, -20, 95), speed: num(m.speed, -20, 95), heading: num(m.heading, -1e3, 1e3), steer: num(m.steer, -.7, .7), score: num(m.score, 0, 1e9),
    offroad: !!m.offroad, hits: Array.isArray(m.hits) ? m.hits.slice(0, 8) : [], seen: performance.now(),
  };
}
export class Convoy {
  constructor(onStatus, onWelcome) { this.status = onStatus; this.welcome = onWelcome; this.links = new Map(); this.players = new Map(); this.peer = null; this.isHost = false; this.code = ''; this.snapshot = null; this.lastSend = 0; this.name = 'Driver'; this.generation = 0; addEventListener('pagehide', () => this.leave()); }
  leave() {
    if (this.serverToken) fetch('/api/leave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: this.serverToken }), keepalive: true }).catch(() => { });
    this.serverToken = null; this.serverBusy = false; this.generation++; clearTimeout(this.timer);
    if (this.peer) this.peer.destroy();
    this.peer = null; this.links.clear(); this.players.clear(); this.snapshot = null; this.code = ''; this.isHost = false; this.status('Solo drive');
  }
  async joinServer(room, name) {
    this.leave(); const generation = this.generation; this.status('Joining server…');
    try {
      const r = await fetch('/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, name }) });
      const data = await r.json(); if (!r.ok) throw Error(data.error);
      if (generation !== this.generation) { fetch('/api/leave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: data.token }) }); return; }
      this.serverToken = data.token; this.serverName = data.name; this.code = data.room; this.lastSend = 0; this.selfId = data.id;
      this.status(data.name + ' · Connected'); this.welcome(data);
    } catch (e) { if (generation === this.generation) this.status(e.message || 'Server unavailable.'); }
  }
  async sendServer(local) {
    const generation = this.generation; this.serverBusy = true;
    try {
      const r = await fetch('/api/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: this.serverToken, local }), signal: AbortSignal.timeout(4000) });
      const data = await r.json(); if (generation !== this.generation) return;
      if (!r.ok) { this.leave(); this.status(data.error); return; }
      data.stamp = performance.now(); this.snapshot = data; this.players.clear();
      for (const p of data.players) this.players.set(p.id, p);
      this.status(this.serverName + ' · ' + data.count + '/20 drivers'); this.serverFailures = 0;
    } catch {
      if (generation === this.generation) { this.serverFailures = (this.serverFailures || 0) + 1; this.status('Reconnecting to server…'); if (this.serverFailures >= 3) { this.leave(); this.status('Server disconnected. Continuing solo.'); } }
    } finally { if (generation === this.generation) this.serverBusy = false; }
  }
  async open(host, code, name) {
    this.leave(); this.isHost = host; this.name = (name || 'Driver').slice(0, 18); const generation = this.generation;
    if (!window.Peer) { this.status('Multiplayer library unavailable. Solo drive is ready.'); return; }
    this.status('Connecting…'); const room = host ? crypto.randomUUID().slice(0, 8) : code.trim().toLowerCase();
    if (!/^[a-z0-9-]{6,40}$/.test(room)) { this.status('Enter the host’s room code.'); return; }
    this.peer = host ? new window.Peer('northline-loop-' + room) : new window.Peer();
    this.timer = setTimeout(() => { if (generation === this.generation && !this.code) { this.status('Connection timed out. Try another network or drive solo.'); this.peer?.destroy(); } }, 20000);
    this.peer.on('open', () => { if (host) { clearTimeout(this.timer); this.code = room; this.status('Hosting ' + room + ' · 1/4 drivers'); } else this.attach(this.peer.connect('northline-loop-' + room, { reliable: true, serialization: 'json', metadata: { name: this.name } }), room); });
    this.peer.on('connection', c => { if (!this.isHost || this.links.size >= 3) { c.on('open', () => { c.send({ type: 'full' }); setTimeout(() => c.close(), 200); }); return; } this.attach(c, room); });
    this.peer.on('error', e => { this.status(e.type === 'peer-unavailable' ? 'Room not found. Check the code and keep the host’s game open.' : `Connection failed (${e.type || 'network'}). Solo drive is available.`); });
    this.peer.on('disconnected', () => this.status('Signaling disconnected · existing connections may continue'));
  }
  attach(c, room) {
    c.on('open', () => {
      clearTimeout(this.timer); this.links.set(c.peer, c);
      if (this.isHost) { c.send({ type: 'welcome', x: this.local?.x, z: this.local?.z, heading: this.local?.heading, name: 'Room ' + this.code }); this.status('Hosting ' + this.code + ` · ${this.links.size + 1}/4 drivers`); }
      else { this.code = room; this.status('Connected to ' + room); }
    });
    c.on('data', m => {
      if (!m || typeof m !== 'object') return;
      if (m.type === 'full') { this.status('Room is full (4 drivers).'); return; }
      if (m.type === 'welcome' && !this.isHost) { this.welcome(m); return; }
      if (m.type === 'state' && this.isHost && Number.isFinite(m.x) && Number.isFinite(m.z)) this.players.set(c.peer, sanitizePlayer(m, c.peer, c.metadata?.name));
      if (m.type === 'world' && !this.isHost && Array.isArray(m.players) && Array.isArray(m.traffic)) {
        m.stamp = performance.now(); this.snapshot = m; this.players.clear();
        for (const p of m.players) if (p.id !== this.peer.id && Number.isFinite(p.x) && Number.isFinite(p.z)) this.players.set(p.id, p);
      }
    });
    c.on('close', () => { this.links.delete(c.peer); this.players.delete(c.peer); if (!this.isHost) { this.code = ''; this.snapshot = null; this.status('Host left. Continuing solo.'); } else this.status('Hosting ' + this.code + ` · ${this.links.size + 1}/4 drivers`); });
    c.on('error', () => this.status('Peer connection failed. Some networks need a TURN relay.'));
  }
  // trafficFor(player) -> snapshot rows near that player (host only).
  tick(now, local, trafficFor) {
    this.local = local;
    if (this.serverToken) { if (!this.serverBusy && now - this.lastSend >= 100) { this.lastSend = now; this.sendServer(local); } return; }
    if (!this.peer || now - this.lastSend < 80) return; this.lastSend = now;
    if (this.isHost) {
      for (const [id, p] of this.players) if (now - p.seen > 10000) this.players.delete(id);
      const players = [{ ...local, hits: undefined, id: this.peer.id, name: this.name }, ...[...this.players.values()].map(({ hits, ...p }) => p)];
      for (const [id, c] of this.links) if (c.open) c.send({ type: 'world', traffic: trafficFor ? trafficFor(this.players.get(id)) : [], players });
    } else for (const c of this.links.values()) if (c.open) c.send({ type: 'state', ...local });
  }
}
