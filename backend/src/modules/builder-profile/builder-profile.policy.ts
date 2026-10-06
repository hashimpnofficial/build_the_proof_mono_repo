import { ConflictError } from '@/lib/errors.js';
import * as repo from './builder-profile.repository.js';

export async function assertUsernameMutable(userId: string) {
  const verifiedCount = await repo.countVerifiedProofs(userId);
  if (verifiedCount > 0) {
    throw new ConflictError('USERNAME_IMMUTABLE', { reason: 'has_verified_proofs' });
  }
}
