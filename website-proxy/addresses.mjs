import { lookup } from 'node:dns/promises';
import { BlockList } from 'node:net';

// Everything that is not the public internet: this machine, private networks, and 169.254.169.254, where AWS hands out credentials.
const inside = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) inside.addSubnet(address, prefix);

export const isPublic = address => !inside.check(address);

/**
 * The address to connect to, or null when it may not be opened. The caller must connect to this exact address: looking the
 * name up a second time could give a different, private one. IPv4 only, so there is one set of rules to get right.
 */
export async function publicAddress(host, port) {
  if (port !== 80 && port !== 443) return null;
  const found = await lookup(host, { all: true, family: 4 }).catch(() => []);
  return found.length && found.every(({ address }) => isPublic(address)) ? found[0].address : null;
}
