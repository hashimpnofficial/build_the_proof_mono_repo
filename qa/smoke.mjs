#!/usr/bin/env node
// Read-only smoke test for a deployed Build The Proof environment. It creates nothing and needs no
// credentials, so it is safe to run against production or staging, locally or from CI:
//
//   node qa/smoke.mjs
//   PUBLIC_URL=https://staging.example.test BUILDER_URL=... COMPANY_URL=... API_URL=... node qa/smoke.mjs
//
// Each check is a problem found in the 2026-11-03 production QA run (docs/qa), so a regression
// shows up here before users meet it. Exit code 1 if any check fails.

const env = (name, fallback) => (process.env[name] || fallback).replace(/\/$/, '');
const PUBLIC = env('PUBLIC_URL', 'https://buildtheproof.in');
const BUILDER = env('BUILDER_URL', 'https://builder.buildtheproof.in');
const COMPANY = env('COMPANY_URL', 'https://company.buildtheproof.in');
const API = env('API_URL', 'https://api.buildtheproof.in');
const FRONTENDS = { public: PUBLIC, builder: BUILDER, company: COMPANY };

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ok    ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error });
    console.log(`  FAIL  ${name}\n          ${error.message}`);
  }
}
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const get = (url, init = {}) => fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000), ...init });
const random = () => Math.random().toString(36).slice(2, 10);

console.log(`Smoke test\n  public  ${PUBLIC}\n  builder ${BUILDER}\n  company ${COMPANY}\n  api     ${API}\n`);

console.log('Availability');
await check('API liveness and readiness', async () => {
  assert((await get(`${API}/health`)).status === 200, '/health is not 200');
  const ready = await get(`${API}/health/ready`);
  assert(ready.status === 200, `/health/ready is ${ready.status}`);
});
for (const [name, base] of Object.entries(FRONTENDS)) {
  await check(`${name} app responds`, async () => assert((await get(base + '/')).status === 200, `${base}/ did not return 200`));
}

console.log('\nSecurity headers (BTP-QA-001)');
for (const [name, base] of Object.entries(FRONTENDS)) {
  await check(`${name} sends security headers and hides X-Powered-By`, async () => {
    const h = (await get(base + '/')).headers;
    const missing = ['strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy'].filter((k) => !h.get(k));
    assert(missing.length === 0, `missing: ${missing.join(', ')}`);
    assert(!h.get('x-powered-by'), `X-Powered-By is exposed (${h.get('x-powered-by')})`);
  });
}

console.log('\nSEO and real 404s (BTP-QA-009, 010)');
await check('robots.txt points at the sitemap', async () => {
  const r = await get(`${PUBLIC}/robots.txt`);
  assert(r.status === 200, `robots.txt is ${r.status}`);
  assert(/sitemap:/i.test(await r.text()), 'robots.txt has no Sitemap line');
});
await check('sitemap.xml is a valid urlset', async () => {
  const r = await get(`${PUBLIC}/sitemap.xml`);
  assert(r.status === 200, `sitemap.xml is ${r.status}`);
  assert((await r.text()).includes('<urlset'), 'not a urlset');
});
await check('home page has a canonical link and Open Graph tags', async () => {
  const html = await (await get(PUBLIC + '/')).text();
  assert(/rel="canonical"/.test(html), 'no canonical link');
  assert(/property="og:title"/.test(html), 'no og:title');
});
for (const path of ['/proofs/', '/builders/']) {
  await check(`an unknown ${path}<slug> page is a real 404`, async () => {
    const r = await get(`${PUBLIC}${path}does-not-exist-${random()}`);
    assert(r.status === 404, `returned ${r.status}, expected 404`);
  });
}
for (const [name, base] of [['builder', BUILDER], ['company', COMPANY]]) {
  await check(`${name} workspace is noindex`, async () => {
    const html = await (await get(base + '/login')).text();
    assert(/name="robots" content="noindex/.test(html), 'no noindex robots meta');
  });
}

console.log('\nAPI error handling and CORS (BTP-QA-002, 011)');
await check('malformed JSON is a 400, not a 500', async () => {
  const r = await get(`${API}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert(r.status === 400, `returned ${r.status}`);
});
await check('an unknown API route is a JSON 404', async () => {
  const r = await get(`${API}/api/v1/nonexistent-${random()}`);
  assert(r.status === 404, `returned ${r.status}`);
  assert((r.headers.get('content-type') || '').includes('json'), `content-type is ${r.headers.get('content-type')}`);
});
await check('an unlisted origin is refused without a server error', async () => {
  const r = await get(`${API}/api/v1/auth/login`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example.test', 'Access-Control-Request-Method': 'POST' } });
  assert(r.status < 500, `returned ${r.status}`);
  assert(!r.headers.get('access-control-allow-origin'), 'the unlisted origin was allowed');
});
for (const [name, base] of Object.entries(FRONTENDS)) {
  await check(`the ${name} origin is allowed by CORS`, async () => {
    const r = await get(`${API}/api/v1/auth/login`, { method: 'OPTIONS', headers: { Origin: base, 'Access-Control-Request-Method': 'POST' } });
    assert(r.headers.get('access-control-allow-origin') === base, `allow-origin is ${r.headers.get('access-control-allow-origin')}`);
  });
}
await check('protected endpoints require a sign-in', async () => {
  for (const path of ['auth/me', 'companies', 'notifications', 'conversations', 'applications']) {
    const status = (await get(`${API}/api/v1/${path}`)).status;
    assert(status === 401, `${path} returned ${status}`);
  }
});

console.log('\nShipped bundles (BTP-QA-003)');
for (const [name, base] of Object.entries(FRONTENDS)) {
  await check(`${name} bundles contain no localhost addresses`, async () => {
    const html = await (await get(base + '/login')).text();
    const chunks = [...new Set(html.match(/\/_next\/static\/[^"']+\.js/g) ?? [])].filter((c) => !/polyfills/.test(c));
    assert(chunks.length > 0, 'found no script chunks to inspect');
    const offenders = [];
    for (const chunk of chunks) {
      const js = await (await get(base + chunk)).text();
      const hit = js.match(/https?:\/\/localhost[:\d/]*/);
      if (hit) offenders.push(`${chunk.split('/').pop()}: ${hit[0]}`);
    }
    assert(offenders.length === 0, offenders.join('; '));
  });
}

console.log('\nRoutes that emails link to (BTP-QA-006)');
await check('the company invite page exists', async () => assert((await get(`${COMPANY}/invite`)).status === 200, 'GET /invite is not 200'));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
process.exit(failed.length ? 1 : 0);
