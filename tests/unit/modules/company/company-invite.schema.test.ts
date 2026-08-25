import { describe, expect, it } from 'vitest';
import { acceptInviteBody, createInviteBody, inviteIdParam, tokenParam } from '@/modules/company/company-invite.schema.js';

const VALID_UUID = '9f1c8b2e-4a3d-4e2f-8b1a-2c3d4e5f6a7b';

describe('createInviteBody', () => {
  it('accepts a valid email and role', () => {
    expect(createInviteBody.safeParse({ email: 'arjun@example.com', role: 'RECRUITER' }).success).toBe(true);
  });

  it('accepts OWNER at the schema level — rejection is a service-layer 403, not a 422', () => {
    expect(createInviteBody.safeParse({ email: 'arjun@example.com', role: 'OWNER' }).success).toBe(true);
  });

  it('lowercases the email', () => {
    const result = createInviteBody.safeParse({ email: 'ARJUN@Example.com', role: 'RECRUITER' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe('arjun@example.com');
  });

  it('rejects an invalid email', () => {
    expect(createInviteBody.safeParse({ email: 'not-an-email', role: 'RECRUITER' }).success).toBe(false);
  });

  it('rejects a missing role', () => {
    expect(createInviteBody.safeParse({ email: 'arjun@example.com' }).success).toBe(false);
  });

  it('rejects an unrecognised role', () => {
    expect(createInviteBody.safeParse({ email: 'arjun@example.com', role: 'CEO' }).success).toBe(false);
  });

  it('rejects an unknown key (.strict())', () => {
    expect(createInviteBody.safeParse({ email: 'arjun@example.com', role: 'RECRUITER', message: 'hi' }).success).toBe(
      false,
    );
  });
});

describe('acceptInviteBody', () => {
  it('accepts a non-empty token', () => {
    expect(acceptInviteBody.safeParse({ token: 'iT8kL2mN5pQ9wX3yZ6aB1cD4eF7gH0jK' }).success).toBe(true);
  });

  it('rejects an empty token', () => {
    expect(acceptInviteBody.safeParse({ token: '' }).success).toBe(false);
  });
});

describe('tokenParam', () => {
  it('accepts a non-empty token', () => {
    expect(tokenParam.safeParse({ token: 'x' }).success).toBe(true);
  });
});

describe('inviteIdParam', () => {
  it('accepts two valid uuids', () => {
    expect(inviteIdParam.safeParse({ companyId: VALID_UUID, inviteId: VALID_UUID }).success).toBe(true);
  });

  it('rejects a non-uuid inviteId', () => {
    expect(inviteIdParam.safeParse({ companyId: VALID_UUID, inviteId: 'nope' }).success).toBe(false);
  });
});
