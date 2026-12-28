// the visit count at the bottom of the site. the page keeps a websocket open, so when someone
// new turns up everyone looking at the page sees the number go up.
import { DurableObject } from 'cloudflare:workers';

const BOT = /bot|crawl|spider|headless|preview|lighthouse/i;
const MOST = 20;   // from one address in a day. plenty for a shared house, not enough to mess with it.

export default {
  async fetch(request, env) {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('this counts visits to narphaaa.github.io\n', { status: 426, headers: { upgrade: 'websocket' } });
    if (!env.SITES.split(' ').includes(request.headers.get('origin'))) return new Response('not from here\n', { status: 403 });
    return env.VISITS.get(env.VISITS.idFromName('site')).fetch(request);
  },
};

const hash = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toHex();

// one of these exists, so there's one number and nobody gets counted twice at once.
export class Visits extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      create table if not exists total (id integer primary key check (id = 1), n integer not null);
      insert or ignore into total values (1, 0);
      create table if not exists today (id integer primary key check (id = 1), date text not null, salt text not null);
      create table if not exists seen (who text primary key, home text not null) without rowid;
      create index if not exists homes on seen (home);
    `);
  }

  get total() { return this.sql.exec('select n from total').one().n; }

  // everyone counts once a day. it has to recognise them for that, but it never stores an address:
  // only a hash with a random salt, and both get deleted when the day's over.
  salt() {
    const date = new Date().toISOString().slice(0, 10), [today] = this.sql.exec('select date, salt from today').toArray();
    if (today?.date === date) return today.salt;
    const salt = crypto.randomUUID();
    this.sql.exec('delete from seen');
    this.sql.exec('insert or replace into today values (1, ?, ?)', date, salt);
    return salt;
  }

  async isNew(request) {
    const agent = request.headers.get('user-agent') ?? '', ip = request.headers.get('cf-connecting-ip') ?? '';
    if (!agent || BOT.test(agent)) return false;
    // ipv6 addresses change all the time, but the first half stays the same.
    const salt = this.salt(), from = ip.split('::')[0].split(':').slice(0, 4).join(':');
    const [home, who] = await Promise.all([hash(`${salt} ${from}`), hash(`${salt} ${from} ${agent}`)]);
    if (this.sql.exec('select count(*) as n from seen where home = ?', home).one().n >= MOST) return false;
    return this.sql.exec('insert or ignore into seen values (?, ?) returning who', who, home).toArray().length > 0;
  }

  async fetch(request) {
    const isNew = await this.isNew(request);
    if (isNew) this.sql.exec('update total set n = n + 1');
    const { 0: theirs, 1: ours } = new WebSocketPair();
    this.ctx.acceptWebSocket(ours);   // lets this go to sleep while people keep the page open
    const n = String(this.total);
    if (isNew) for (const ws of this.ctx.getWebSockets()) { try { ws.send(n); } catch { /* they've just left */ } }
    else ours.send(n);
    return new Response(null, { status: 101, webSocket: theirs });
  }

  // the page never sends anything, so whatever does isn't the page.
  webSocketMessage(ws) { ws.close(1008, 'just listen'); }
  webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* already closed */ } }
}
