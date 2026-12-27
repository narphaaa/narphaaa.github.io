// gets merged pull requests and approved guestbook drawings from GitHub.
import { decode } from '../src/js/codec.js';

export const LABEL = 'guestbook', MAX_GUESTS = 60;

// not search(): with the token GitHub Actions gets, that quietly leaves out every repo but this one.
const PULLS = `query($author:String!,$after:String){user(login:$author){
  pullRequests(states:MERGED,first:100,after:$after,orderBy:{field:CREATED_AT,direction:DESC}){
    pageInfo{hasNextPage endCursor}
    nodes{number title url mergedAt repository{nameWithOwner isPrivate owner{login}}}}}}`;

const GUESTS = `query($owner:String!,$name:String!,$label:String!,$after:String){repository(owner:$owner,name:$name){
  issues(labels:[$label],first:50,after:$after,orderBy:{field:CREATED_AT,direction:DESC}){
    pageInfo{hasNextPage endCursor}
    nodes{number body lastEditedAt author{login}
      timelineItems(itemTypes:[LABELED_EVENT],last:50){nodes{... on LabeledEvent{createdAt label{name}}}}}}}}`;

// only other people's public repos. a token on your own computer can see your private ones too.
export function readPulls(nodes, author) {
  const theirs = n => n?.mergedAt && !n.repository.isPrivate && n.repository.owner.login.toLowerCase() !== author.toLowerCase();
  return nodes.filter(theirs).map(n => ({ repo: n.repository.nameWithOwner, number: n.number, title: n.title, url: n.url, mergedAt: n.mergedAt }));
}

// anyone can open an issue, so nothing in it is trusted. only the owner can add the label, and an issue
// edited after that is dropped, or people could swap in a different drawing once theirs was approved.
export function readGuests(nodes) {
  const out = [];
  for (const { body, lastEditedAt, author, timelineItems } of nodes) {
    const approved = timelineItems.nodes.filter(e => e?.label?.name === LABEL).map(e => e.createdAt).sort().at(-1);
    if (!approved || (lastEditedAt && lastEditedAt >= approved)) continue;
    const code = /^drawing: ([A-Za-z0-9_-]+)\s*$/m.exec(body ?? '')?.[1];
    if (code && decode(code)) out.push({ code, by: author?.login ?? 'someone' });
  }
  return out.slice(0, MAX_GUESTS);
}

export async function fetchAll({ token, author, repo, fetch = globalThis.fetch }) {
  const ask = async (query, variables) => {
    for (let attempt = 1; ; attempt++) {
      let problem;
      try {
        const r = await fetch('https://api.github.com/graphql', {
          method: 'POST', body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(20_000),
          headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'personal-site-build' },
        });
        const json = r.ok ? await r.json() : null;
        if (json?.data && !json.errors) return json.data;
        problem = json?.errors?.map(e => e.message).join('; ') ?? `HTTP ${r.status}`;
        if (r.status === 401) attempt = 3;
      } catch (e) { problem = e.message; }
      if (attempt >= 3) throw new Error(`GitHub: ${problem}`);
      await new Promise(done => setTimeout(done, attempt * 1000));
    }
  };
  const pages = async (query, variables, pick) => {
    const nodes = [];
    for (let after = null; ;) {
      const page = pick(await ask(query, { ...variables, after }));
      nodes.push(...page.nodes);
      if (!page.pageInfo.hasNextPage) return nodes;
      after = page.pageInfo.endCursor;
    }
  };
  const [owner, name] = repo.split('/');
  const [pulls, guests] = await Promise.all([
    pages(PULLS, { author }, d => d.user.pullRequests),
    pages(GUESTS, { owner, name, label: LABEL }, d => d.repository?.issues ?? { nodes: [], pageInfo: {} }),
  ]);
  return { pulls: readPulls(pulls, author), guests: readGuests(guests) };
}
