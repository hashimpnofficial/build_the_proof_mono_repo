import { describe, expect, it } from 'vitest';
import { signLocalUrl, verifyLocalSignature } from '@/lib/storage/local-signature.js';

const SECRET = 'a'.repeat(32);

describe('signLocalUrl / verifyLocalSignature', () => {
  it('a freshly signed URL verifies successfully', () => {
    const exp = Math.floor(Date.now() / 1000) + 900;
    const sig = signLocalUrl('PUT', 'users/1/avatar/x.png', exp, SECRET);
    expect(verifyLocalSignature('PUT', 'users/1/avatar/x.png', exp, sig, SECRET)).toBe(true);
  });

  it('rejects a signature for a different key', () => {
    const exp = Math.floor(Date.now() / 1000) + 900;
    const sig = signLocalUrl('PUT', 'users/1/avatar/x.png', exp, SECRET);
    expect(verifyLocalSignature('PUT', 'users/2/avatar/x.png', exp, sig, SECRET)).toBe(false);
  });

  it('rejects a signature for a different method', () => {
    const exp = Math.floor(Date.now() / 1000) + 900;
    const sig = signLocalUrl('PUT', 'users/1/avatar/x.png', exp, SECRET);
    expect(verifyLocalSignature('GET', 'users/1/avatar/x.png', exp, sig, SECRET)).toBe(false);
  });

  it('rejects an expired signature', () => {
    const exp = Math.floor(Date.now() / 1000) - 10;
    const sig = signLocalUrl('PUT', 'users/1/avatar/x.png', exp, SECRET);
    expect(verifyLocalSignature('PUT', 'users/1/avatar/x.png', exp, sig, SECRET)).toBe(false);
  });

  it('rejects a signature produced with a different secret', () => {
    const exp = Math.floor(Date.now() / 1000) + 900;
    const sig = signLocalUrl('PUT', 'users/1/avatar/x.png', exp, SECRET);
    expect(verifyLocalSignature('PUT', 'users/1/avatar/x.png', exp, sig, 'b'.repeat(32))).toBe(false);
  });

  it('rejects a tampered (wrong-length) signature without throwing', () => {
    const exp = Math.floor(Date.now() / 1000) + 900;
    expect(verifyLocalSignature('PUT', 'users/1/avatar/x.png', exp, 'not-a-real-sig', SECRET)).toBe(false);
  });
});
