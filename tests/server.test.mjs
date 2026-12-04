import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

test('real HTTP server: pages, assets, 20 concurrent sessions, malformed requests and cleanup', async () => {
  const child = spawn(process.execPath, ['server.cjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: '4192', HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await Promise.race([once(child.stdout, 'data'), new Promise((_, reject) => setTimeout(() => reject(Error('Server timeout')), 5000).unref())]);
    const base = 'http://127.0.0.1:4192';
    const post = async (path, data) => { const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); return { status: r.status, data: await r.json() }; };
    assert.equal((await fetch(base)).status, 200);
    for (const f of ['/game.js', '/world.js', '/map-data.js', '/assets/sunset.hdr']) assert.equal((await fetch(base + f)).status, 200, f);
    assert.equal((await fetch(base + '/../server.cjs')).status === 200, false);
    const rooms = await (await fetch(base + '/api/rooms')).json();
    assert.equal(rooms.length, 3);
    const joins = await Promise.all(Array.from({ length: 20 }, (_, i) => post('/api/join', { room: 'dallas-1', name: 'Test ' + i })));
    assert(joins.every(r => r.status === 200 && Number.isFinite(r.data.x)));
    assert.equal(new Set(joins.map(r => r.data.token)).size, 20);
    assert.equal((await post('/api/join', { room: 'dallas-1' })).status, 409);
    for (let tick = 0; tick < 3; tick++) {
      const states = await Promise.all(joins.map(({ data }) => post('/api/state', { token: data.token, local: { x: data.x, z: data.z, s: 0, d: 200, speed: 0, heading: data.heading, steer: 0, score: 0 } })));
      assert(states.every(r => r.status === 200 && r.data.players.length === 19 && Array.isArray(r.data.traffic)));
    }
    assert.equal((await fetch(base + '/api/join', { method: 'POST', body: 'broken' })).status, 400);
    await Promise.all(joins.map(({ data }) => post('/api/leave', { token: data.token })));
    assert.equal((await (await fetch(base + '/api/rooms')).json())[0].players, 0);
  } finally { child.kill(); await once(child, 'exit'); }
});
