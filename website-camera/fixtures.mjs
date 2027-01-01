// Stands in for the proxy in test.mjs: answers every address with a page made for the test.
import { createServer } from 'node:http';
const page = (body, title = 'A test site') => `<!doctype html><title>${title}</title><body style="margin:0">${body}`;
const SITES = {
  'plain.test': { body: page('<h1>Hello</h1><div style="height:3000px;background:linear-gradient(red,blue)"></div>') },
  'endless.test': { body: page('<div style="height:50000px;background:green"></div>') },
  'deny.test': { headers: { 'X-Frame-Options': 'DENY' }, body: page('No frames') },
  'missing.test': { status: 404, body: page('Not here') },
  'file.test': { headers: { 'Content-Type': 'application/pdf' }, body: '%PDF-1.4' },
  'alert.test': { body: page('<script>alert("stop")</script>After the alert', 'Alert') },
};
createServer((request, response) => {
  if (request.url === '/health') return response.end('ok');
  const { hostname } = new URL(request.url, 'http://none.test'), site = SITES[hostname];
  if (hostname === 'slow.test') return; // Never answers.
  if (!site) return response.writeHead(403).end();
  response.writeHead(site.status ?? 200, { 'Content-Type': 'text/html; charset=utf-8', ...site.headers }).end(site.body);
}).on('connect', (_request, socket) => socket.end('HTTP/1.1 403 Forbidden\r\n\r\n')).listen(3128);
