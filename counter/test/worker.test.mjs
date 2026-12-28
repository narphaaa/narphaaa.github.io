// runs the real worker with the real config, just on this computer.
import test, { before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createTestHarness } from 'wrangler';

const SITE = 'https://narphaaa.com', it = { name: 'site' };
const server = createTestHarness({ root: fileURLToPath(new URL('..', import.meta.url)), workers: [{ configPath: './wrangler.jsonc' }] });
before(() => server.listen());
beforeEach(() => server.reset());
after(() => server.close());

const worker = () => server.getWorker();
const storage = () => worker().getDurableObjectStorage('VISITS', it);
const until = async (check, what) => { for (let i = 0; i < 150; i++) { if (check()) return; await new Promise(r => setTimeout(r, 20)); } assert.fail(`never happened: ${what}`); };

async function visit(ip, { origin = SITE, agent = 'a browser' } = {}) {
  const r = await worker().fetch('/', { headers: { upgrade: 'websocket', origin, 'user-agent': agent, 'cf-connecting-ip': ip } });
  if (!r.webSocket) return { status: r.status };
  const person = { heard: [], ws: r.webSocket, closed: null };
  r.webSocket.addEventListener('message', e => person.heard.push(e.data));
  r.webSocket.addEventListener('close', e => { person.closed = e.code; });
  r.webSocket.accept();
  await until(() => person.heard.length, 'the first number');
  return person;
}

test('everyone on the page sees the number go up', async () => {
  const a = await visit('1.1.1.1'), b = await visit('2.2.2.2');
  await until(() => a.heard.length === 2, 'a hearing about b');
  assert.deepEqual([a.heard, b.heard], [['1', '2'], ['2']]);
});

test('refreshing does not count again, and nobody else hears about it', async () => {
  const a = await visit('1.1.1.1'), again = await visit('1.1.1.1');
  assert.deepEqual(again.heard, ['1']);
  const other = await visit('1.1.1.1', { agent: 'another browser' });
  assert.deepEqual(other.heard, ['2']);
  await until(() => a.heard.length === 2, 'a hearing about the other one');
  assert.deepEqual(a.heard, ['1', '2']);
});

test('lots of people at once all get counted', async () => {
  const people = await Promise.all(Array.from({ length: 40 }, (_, i) => visit(`9.9.9.${i}`)));
  await until(() => people.every(p => p.heard.at(-1) === '40'), 'everyone getting to 40');
});

test('bots see the number but do not count', async () => {
  await visit('1.1.1.1');
  for (const agent of ['Mozilla/5.0 (compatible; Googlebot/2.1)', 'HeadlessChrome/159.0']) assert.deepEqual((await visit('2.2.2.2', { agent })).heard, ['1']);
});

test('one address can only add 20 a day', async () => {
  for (let i = 0; i < 25; i++) await visit('1.1.1.1', { agent: `browser ${i}` });
  assert.deepEqual((await visit('1.1.1.1', { agent: 'one more' })).heard, ['20']);
  assert.deepEqual((await visit('2.2.2.2')).heard, ['21'], 'everyone else still counts');
});

test('a new ipv6 address in the same house is the same person', async () => {
  await visit('2001:db8:1:2:aaaa::1');
  assert.deepEqual((await visit('2001:db8:1:2:bbbb:1:2:3')).heard, ['1']);
  assert.deepEqual((await visit('2001:db8:1:3:aaaa::1')).heard, ['2']);
});

test('someone leaving does not break it for the rest', async () => {
  const a = await visit('1.1.1.1'), b = await visit('2.2.2.2');
  a.ws.close(1000);
  await until(() => a.closed, 'a leaving');
  await visit('3.3.3.3');
  await until(() => b.heard.at(-1) === '3', 'b getting to 3');
});

test('it can go to sleep with the page open and still remember everything', async () => {
  const a = await visit('1.1.1.1');
  await worker().evictDurableObject('VISITS', { ...it, webSockets: 'hibernate' });
  assert.deepEqual((await visit('1.1.1.1')).heard, ['1'], 'still knows them');
  assert.deepEqual((await visit('2.2.2.2')).heard, ['2']);
  await until(() => a.heard.at(-1) === '2', 'a hearing about it after the sleep');
});

test('the next day you count again, and yesterday is forgotten', async () => {
  await visit('1.1.1.1'); await visit('2.2.2.2');
  const sql = await storage(), [{ salt }] = await sql.exec('select salt from today');
  await sql.exec("update today set date = '2020-01-01'");
  assert.deepEqual((await visit('1.1.1.1')).heard, ['3']);
  assert.equal((await sql.exec('select who from seen')).length, 1);
  assert.notEqual((await sql.exec('select salt from today'))[0].salt, salt);
});

test('nothing it keeps says who you are', async () => {
  await visit('203.0.113.7', { agent: 'a very specific browser' });
  const sql = await storage(), kept = [];
  for (const table of ['total', 'today', 'seen']) kept.push(...await sql.exec(`select * from ${table}`));
  assert.equal(kept.length, 3);
  assert.doesNotMatch(JSON.stringify(kept), /203\.0\.113|specific/);
});

test('only the site can use it, and it only listens', async () => {
  assert.equal((await visit('1.1.1.1', { origin: 'https://example.com' })).status, 403);
  assert.deepEqual((await visit('1.1.1.1', { origin: 'https://narphaaa.github.io', agent: 'check-bot' })).heard, ['0'], 'the old address still works');
  assert.equal((await visit('1.1.1.1', { origin: `${SITE}.example.com` })).status, 403);
  assert.equal((await worker().fetch('/')).status, 426);
  const a = await visit('1.1.1.1');
  assert.deepEqual(a.heard, ['1'], 'the refused ones were not counted');
  a.ws.send('999999');
  await until(() => a.closed, 'being closed');
  assert.equal(a.closed, 1008);
});
