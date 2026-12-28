import test from 'node:test'; import A from 'node:assert'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'w-')), 'w.mjs'); fs.copyFileSync(new URL('./worker.js', import.meta.url), f); const W = (await import(f)).default;
const kv = new Map(), env = { SUBS: { get: async (k, t) => kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null, put: async (k, v) => void kv.set(k, v), delete: async k => void kv.delete(k), list: async ({ prefix }) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } };
let out = []; globalThis.fetch = async u => { out.push(u.slice(-1)); return new Response(null, { status: u.endsWith('X') ? 410 : 201 }); };
const key = 'a'.repeat(64), P = async (p, b, k = key) => { const r = await W.fetch(new Request('https://r.test' + p, { method: 'POST', body: JSON.stringify({ key: k, ...b }) }), env); return { s: r.status, ...(await r.json()) }; };
const b64 = b => Buffer.from(b).toString('base64url');
const sub = async n => { const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); return { endpoint: 'https://push.test/' + n, keys: { p256dh: b64(await crypto.subtle.exportKey('raw', k.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16))) } }; };
const a = '1'.repeat(64), b = '2'.repeat(64), cron = async d => { out = []; await W.scheduled({ scheduledTime: Date.parse(d + 'T08:00:00Z') }, env); return out.sort().join(''); };
test('envois ciblés et rappels', async () => {
  await P('/subscribe', { sub: await sub('A'), who: a }); await P('/subscribe', { sub: await sub('B'), who: b }); await P('/subscribe', { sub: await sub('R'), resp: true });
  A.equal((await P('/turn', { who: a, t: 1, limit: '2027-01-02' }, 'b'.repeat(64))).s, 403);
  out = []; await P('/turn', { who: a, t: 1, limit: '2027-01-02' }); A.deepEqual(out, ['A']);
  out = []; await P('/turn', { who: a, t: 1, limit: '2027-01-02' }); A.deepEqual(out, []);
  A.equal(await cron('2026-12-30'), ''); A.equal(await cron('2027-01-01'), 'A'); A.equal(await cron('2027-01-02'), 'A'); A.equal(await cron('2027-01-03'), 'AR'); A.equal(await cron('2027-01-04'), '');
  out = []; await P('/turn', { who: b, t: 1, limit: '2027-01-09' }); A.deepEqual(out, ['B']); A.equal(await cron('2027-01-08'), 'B');
  await P('/turn', {}); A.equal(await cron('2027-01-20'), '');
  await P('/subscribe', { sub: await sub('X'), who: a }); await P('/turn', { who: a, t: 2, limit: '2027-02-02' }); A.equal([...kv.values()].some(v => v.includes('test/X')), false);
});
