import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const char of text.toUpperCase().replace(/=+$/, '').replace(/\s/g, '')) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error('Invalid base32 character');
    value = (value << 5) | index; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const generateSecret = () => base32Encode(randomBytes(20));

function hotp(secret: Buffer, counter: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hash = createHmac('sha1', secret).update(message).digest();
  const offset = hash[hash.length - 1]! & 0xf;
  const code = ((hash[offset]! & 0x7f) << 24) | (hash[offset + 1]! << 16) | (hash[offset + 2]! << 8) | hash[offset + 3]!;
  return String(code % 1_000_000).padStart(6, '0');
}

export const totpAt = (secretBase32: string, timeMs: number) => hotp(base32Decode(secretBase32), Math.floor(timeMs / 30_000));

/** Accepts the current code and one step either side to tolerate clock drift. */
export function verifyTotp(secretBase32: string, token: string, nowMs = Date.now(), window = 1): boolean {
  const candidate = token.replace(/\s/g, '');
  if (!/^\d{6}$/.test(candidate)) return false;
  const secret = base32Decode(secretBase32), step = Math.floor(nowMs / 30_000);
  let matched = false;
  for (let offset = -window; offset <= window; offset++) {
    if (timingSafeEqual(Buffer.from(hotp(secret, step + offset)), Buffer.from(candidate))) matched = true;
  }
  return matched;
}

export const otpauthUrl = (secretBase32: string, account: string, issuer = 'Build The Proof') =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

const keyFrom = (material: string) => createHash('sha256').update('totp-secret-v1:' + material).digest();

/** AES-256-GCM so the stored secret is useless without the server key. */
export function encryptSecret(plain: string, keyMaterial: string): string {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', keyFrom(keyMaterial), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), body.toString('base64')].join(':');
}

export function decryptSecret(stored: string, keyMaterial: string): string {
  const [version, iv, tag, body] = stored.split(':');
  if (version !== 'v1' || !iv || !tag || !body) throw new Error('Unreadable two-factor secret');
  const decipher = createDecipheriv('aes-256-gcm', keyFrom(keyMaterial), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
}

export const hashRecoveryCode = (code: string) => createHash('sha256').update(code.trim().toLowerCase().replace(/-/g, '')).digest('hex');
export const generateRecoveryCodes = (count = 8) => Array.from({ length: count }, () => { const hex = randomBytes(5).toString('hex'); return hex.slice(0, 5) + '-' + hex.slice(5); });
