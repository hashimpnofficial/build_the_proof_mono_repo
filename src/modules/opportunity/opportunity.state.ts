import type { OpportunityStatus } from '@prisma/client';
import { ConflictError } from '@/lib/errors.js';

// Declared as data, not an if-chain (architecture/technical-design.md §3), so
// the legal transitions are enumerable and testable against the docs.
// `publish` also carries its own multi-gate validation (company verification,
// completeness, deadline) that doesn't reduce to a single guard — that lives
// in opportunity.service.ts, not here.
export interface OpportunityTransition {
  from: readonly OpportunityStatus[];
  to: OpportunityStatus;
}

export const OPPORTUNITY_TRANSITIONS = {
  publish: { from: ['DRAFT'], to: 'PUBLISHED' },
  close: { from: ['PUBLISHED'], to: 'CLOSED' },
  archive: { from: ['CLOSED'], to: 'ARCHIVED' },
  restore: { from: ['ARCHIVED'], to: 'CLOSED' },
} as const satisfies Record<string, OpportunityTransition>;

export type OpportunityTransitionName = keyof typeof OPPORTUNITY_TRANSITIONS;

export function assertTransitionAllowed(name: OpportunityTransitionName, status: OpportunityStatus): void {
  const transition = OPPORTUNITY_TRANSITIONS[name];
  if (!(transition.from as readonly OpportunityStatus[]).includes(status)) {
    throw new ConflictError('OPPORTUNITY_INVALID_TRANSITION', {
      from: status,
      to: transition.to,
      allowedFrom: transition.from,
    });
  }
}
