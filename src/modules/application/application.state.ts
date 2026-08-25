import type { ApplicationStage } from '@prisma/client';

export const STAGE_ORDINALS: Record<ApplicationStage, number> = {
  APPLIED: 1,
  PROOF_REVIEW: 2,
  QUALIFIED: 3,
  SHORTLISTED: 4,
  ASSESSMENT: 5,
  INTERVIEW: 6,
  OFFER: 7,
  HIRED: 8,
  REJECTED: 99,
};

export function isValidTransition(
  from: ApplicationStage,
  to: ApplicationStage
): { valid: boolean; reason?: string } {
  if (from === 'HIRED' || from === 'REJECTED') {
    return { valid: false, reason: 'APPLICATION_TERMINAL' };
  }

  if (to === 'REJECTED') {
    return { valid: true };
  }

  if (to === 'HIRED') {
    if (from === 'OFFER') return { valid: true };
    return { valid: false, reason: 'APPLICATION_INVALID_TRANSITION' };
  }

  const fromOrdinal = STAGE_ORDINALS[from];
  const toOrdinal = STAGE_ORDINALS[to];

  if (toOrdinal > fromOrdinal) {
    // Forward skip of any distance is allowed
    return { valid: true };
  }

  if (toOrdinal === fromOrdinal - 1) {
    // Backward exactly one ordinal is allowed
    return { valid: true };
  }

  if (toOrdinal === fromOrdinal) {
    return { valid: false, reason: 'APPLICATION_INVALID_TRANSITION' };
  }

  return { valid: false, reason: 'APPLICATION_BACKWARD_STEP_INVALID' };
}
