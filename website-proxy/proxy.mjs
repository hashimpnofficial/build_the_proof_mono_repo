// An HTTP proxy that only reaches public addresses, on ports 80 and 443. Anything else gets 403.
import { createServer, request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { publicAddress } from './addresses.mjs';

const IDLE_MS = 30_000;
const refused = (host, port) => console.log(JSON.stringify({ refused: `${host}:${port}`.slice(0, 200) }));

const server = createServer(async (request, response) => {
  if (request.url === '/health') return response.writeHead(200).end('ok');
  let url;
  try { url = new URL(request.url); } catch { return response.writeHead(400).end(); }
  const port = Number(url.port || 80), address = url.protocol === 'http:' ? await publicAddress(url.hostname, port) : null;
  if (!address) { refused(url.hostname, port); return response.writeHead(403).end(); }
  const { 'proxy-connection': _, 'proxy-authorization': __, ...headers } = request.headers;
  const onward = httpRequest({ host: address, port, method: request.method, path: url.pathname + url.search, headers: { ...headers, host: url.host }, timeout: IDLE_MS }, answer => {
    response.writeHead(answer.statusCode, answer.headers);
    answer.on('error', () => response.destroy());
    answer.pipe(response);
  });
  onward.on('timeout', () => onward.destroy());
  onward.on('error', () => { if (response.headersSent) response.destroy(); else response.writeHead(502).end(); });
  response.on('close', () => onward.destroy());
  request.pipe(onward);
});

server.on('connect', async (request, client, head) => {
  client.on('error', () => client.destroy());
  const [, host, port] = request.url.match(/^([^:[\]]+):(\d+)$/) ?? [], address = host ? await publicAddress(host, Number(port)) : null;
  if (!address) { refused(host ?? request.url, port ?? ''); return client.end('HTTP/1.1 403 Forbidden\r\n\r\n'); }
  const site = connect({ host: address, port: Number(port) }, () => {
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    site.write(head);
    site.pipe(client).pipe(site);
  });
  for (const [socket, other] of [[site, client], [client, site]]) {
    socket.setTimeout(IDLE_MS, () => socket.destroy());
    socket.on('error', () => other.destroy());
    socket.on('close', () => other.destroy());
  }
});
server.on('clientError', (_error, socket) => socket.destroy());
server.maxConnections = 256;
server.listen(3128);
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
