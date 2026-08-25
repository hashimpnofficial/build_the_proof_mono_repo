import { createHmac, timingSafeEqual } from 'node:crypto';

function sign(method: string, key: string, exp: number, secret: string): string {
  return createHmac('sha256', secret).update(`${method}:${key}:${exp}`).digest('hex');
}

export function signLocalUrl(method: string, key: string, exp: number, secret: string): string {
  return sign(method, key, exp, secret);
}

export function verifyLocalSignature(
  method: string,
  key: string,
  exp: number,
  sig: string,
  secret: string,
): boolean {
  if (Date.now() / 1000 > exp) return false;

  const expected = Buffer.from(sign(method, key, exp, secret), 'hex');
  const provided = Buffer.from(sig, 'hex');
  if (expected.length !== provided.length) return false;

  return timingSafeEqual(expected, provided);
}
