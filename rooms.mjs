// Room service: up to 20 drivers per room share one traffic simulation that
// runs only around the players. Players are ghosts to each other.
import { randomUUID } from 'node:crypto';
import { TrafficSim } from './public/traffic.js';
import { SPAWN } from './public/meet.js';

const ROOMS = [['dallas-1', 'Dallas Loop · Sachse'], ['dallas-2', 'Dallas Loop · Irving'], ['dallas-3', 'Dallas Loop · Night runners']];
const finite = (v, lo, hi) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null;

export function createRooms(clock = () => Date.now()) {
  const rooms = ROOMS.map(([id, name], i) => ({ id, name, players: new Map(), traffic: new TrafficSim({ seed: 38127 + i * 933, density: 10.5 }) }));
  const sessions = new Map();
  function clean() { for (const [token, s] of sessions) if (clock() - s.player.seen > 10000) { s.room.players.delete(token); sessions.delete(token); } }
  return {
    list() { clean(); return rooms.map(r => ({ id: r.id, name: r.name, players: r.players.size, capacity: 20 })); },
    join(id, name) {
      clean();
      const room = id ? rooms.find(r => r.id === id) : rooms.filter(r => r.players.size < 20).sort((a, b) => b.players.size - a.players.size)[0];
      if (!room) return { error: 'No room available. Refresh the server list.', status: 404 };
      if (room.players.size >= 20) return { error: 'Room is full. Choose another server or Quick Join.', status: 409 };
      const token = randomUUID();
      const player = { id: randomUUID(), name: String(name || 'Driver').slice(0, 18), x: SPAWN.x, z: SPAWN.z, s: 0, d: 200, vs: 0, speed: 0, heading: SPAWN.heading, steer: 0, score: 0, offroad: true, seen: clock() };
      room.players.set(token, player); sessions.set(token, { room, player });
      return { token, id: player.id, room: room.id, name: room.name, x: SPAWN.x, z: SPAWN.z, heading: SPAWN.heading };
    },
    leave(token) { const s = sessions.get(token); if (s) s.room.players.delete(token); sessions.delete(token); },
    state(token, local) {
      clean();
      const s = sessions.get(token); if (!s) return { error: 'Session expired. Join a server again.', status: 401 };
      const p = s.player;
      for (const k of ['x', 'z', 'heading']) if (!Number.isFinite(local[k])) return { error: 'Invalid driving state', status: 400 };
      p.x = finite(local.x, -2e5, 2e5); p.z = finite(local.z, -2e5, 2e5); p.heading = local.heading;
      p.s = finite(local.s, 0, 2e5) ?? p.s; p.d = finite(local.d, -500, 500) ?? p.d; p.vs = finite(local.vs, -20, 95) ?? 0;
      p.speed = finite(local.speed, -20, 95) ?? 0; p.steer = finite(local.steer, -.7, .7) ?? 0; p.score = finite(local.score, 0, 1e9) ?? 0; p.offroad = !!local.offroad; p.seen = clock();
      if (Array.isArray(local.hits)) for (const h of local.hits.slice(0, 8)) if (Array.isArray(h) && h.every(Number.isFinite)) s.room.traffic.hit(h[0], Math.max(-15, Math.min(15, h[1])), Math.max(-1.5, Math.min(1.5, h[2])));
      return { traffic: s.room.traffic.snapshot(p.s, 1300), players: [...s.room.players.values()].filter(o => o !== p).map(({ seen, ...o }) => o), count: s.room.players.size };
    },
    step(dt) { clean(); for (const r of rooms) if (r.players.size) r.traffic.step(dt, [...r.players.values()].map(p => ({ id: p.id, s: p.s, d: p.d, vs: p.vs, offroad: p.offroad }))); },
    rooms,
  };
}
