// A tiny stand-in for github.com and api.github.com, used by the browser QA so the GitHub import
// flow runs end to end without real credentials. Point the backend at it with
//   GITHUB_CLIENT_ID=stub GITHUB_CLIENT_SECRET=stub
//   GITHUB_API_URL=http://127.0.0.1:4010 GITHUB_OAUTH_URL=http://127.0.0.1:4010
// Usage: node qa/fixtures/github-stub.mjs   (PORT defaults to 4010)
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 4010);
const TOKEN = 'gho_stub_token';
const LOGIN = 'qa-dev';

const README = `# Pocket Budget

[![build](https://img.shields.io/badge/build-passing-green)](https://ci.example.com)

A tiny budgeting app that tracks spending across shared wallets for flatmates.

## Why
Splitting rent and groceries in spreadsheets kept breaking, so people stopped tracking at all.

## How it works
The API stores every expense as an event and the app replays them to compute balances offline first.

## Features
- Shared wallets
- Offline sync
- Monthly reports
`;

const repos = {
  'qa-dev/pocket-budget': {
    id: 1, name: 'pocket-budget', full_name: 'qa-dev/pocket-budget', private: false, fork: false, stargazers_count: 12,
    description: 'Budgeting for flatmates', language: 'TypeScript', html_url: 'https://github.com/qa-dev/pocket-budget',
    homepage: 'https://pocket.example.com', topics: ['react', 'budget'], created_at: '2025-03-04T10:00:00Z', pushed_at: '2025-06-20T10:00:00Z',
    owner: { login: LOGIN }, languages: { TypeScript: 80000, CSS: 15000 }, readme: README,
    manifests: { 'package.json': JSON.stringify({ dependencies: { next: '15', react: '19', prisma: '5' }, devDependencies: { typescript: '5' } }) },
    contributors: [{ login: LOGIN, contributions: 142 }],
  },
  'qa-dev/secret-notes': {
    id: 2, name: 'secret-notes', full_name: 'qa-dev/secret-notes', private: true, fork: false, stargazers_count: 0,
    description: null, language: 'Python', html_url: 'https://github.com/qa-dev/secret-notes', homepage: null, topics: [],
    created_at: '2026-01-02T10:00:00Z', pushed_at: '2026-01-05T10:00:00Z', owner: { login: LOGIN }, languages: { Python: 5000 }, readme: null,
    manifests: {}, contributors: [{ login: LOGIN, contributions: 4 }, { login: 'someone', contributions: 6 }],
  },
};

const send = (res, status, body, type = 'application/json') => { res.writeHead(status, { 'Content-Type': type }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
const readBody = req => new Promise(done => { let data = ''; req.on('data', c => { data += c; }); req.on('end', () => done(data)); });

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  const path = url.pathname;

  // ---- OAuth (github.com) ----
  if (path === '/login/oauth/authorize') {
    // Approve instantly, like a user who has already authorised the app.
    const back = new URL(url.searchParams.get('redirect_uri') ?? '');
    back.searchParams.set('code', 'stub-code');
    back.searchParams.set('state', url.searchParams.get('state') ?? '');
    res.writeHead(302, { Location: back.toString() }); res.end(); return;
  }
  if (path === '/login/oauth/access_token' && req.method === 'POST') {
    const body = JSON.parse((await readBody(req)) || '{}');
    if (body.code !== 'stub-code') return send(res, 200, { error: 'bad_verification_code' });
    return send(res, 200, { access_token: TOKEN, scope: 'repo,read:user', token_type: 'bearer' });
  }
  if (path.startsWith('/applications/') && req.method === 'DELETE') { res.writeHead(204); res.end(); return; }

  // ---- API (api.github.com) ----
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(res, 401, { message: 'Bad credentials' });
  if (path === '/user') return send(res, 200, { id: 4242, login: LOGIN, avatar_url: null });
  if (path === '/user/repos') return send(res, 200, Object.values(repos).map(({ languages, readme, manifests, contributors, ...summary }) => summary));

  const m = /^\/repos\/([^/]+)\/([^/]+)(?:\/(.*))?$/.exec(path);
  if (!m) return send(res, 404, { message: 'Not Found' });
  const repo = repos[`${m[1]}/${m[2]}`];
  if (!repo) return send(res, 404, { message: 'Not Found' });
  const rest = m[3] ?? '';
  if (rest === '') { const { languages, readme, manifests, contributors, ...summary } = repo; return send(res, 200, summary); }
  if (rest === 'languages') return send(res, 200, repo.languages);
  if (rest === 'readme') return repo.readme ? send(res, 200, repo.readme, 'text/plain') : send(res, 404, { message: 'Not Found' });
  if (rest === 'contributors') return send(res, 200, repo.contributors);
  if (rest === 'contents') return send(res, 200, [{ name: 'README.md', type: 'file' }, { name: 'src', type: 'dir' }, ...Object.keys(repo.manifests).map(name => ({ name, type: 'file' }))]);
  if (rest.startsWith('contents/')) { const file = repo.manifests[decodeURIComponent(rest.slice(9))]; return file ? send(res, 200, file, 'text/plain') : send(res, 404, { message: 'Not Found' }); }
  return send(res, 404, { message: 'Not Found' });
}).listen(PORT, '127.0.0.1', () => console.log(`GitHub stub listening on http://127.0.0.1:${PORT}`));
