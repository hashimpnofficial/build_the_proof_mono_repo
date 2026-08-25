import { describe, expect, it } from 'vitest';
import { OPPORTUNITY_TRANSITIONS, assertTransitionAllowed } from '@/modules/opportunity/opportunity.state.js';

describe('OPPORTUNITY_TRANSITIONS', () => {
  it('matches the documented DRAFT -> PUBLISHED -> CLOSED -> ARCHIVED -> (restore) -> CLOSED machine', () => {
    expect(OPPORTUNITY_TRANSITIONS).toEqual({
      publish: { from: ['DRAFT'], to: 'PUBLISHED' },
      close: { from: ['PUBLISHED'], to: 'CLOSED' },
      archive: { from: ['CLOSED'], to: 'ARCHIVED' },
      restore: { from: ['ARCHIVED'], to: 'CLOSED' },
    });
  });

  it('BR-73: there is no transition back to PUBLISHED from CLOSED', () => {
    const targets = Object.values(OPPORTUNITY_TRANSITIONS).map((t) => t.to);
    expect(targets.filter((to) => to === 'PUBLISHED')).toEqual(['PUBLISHED']);
    expect(OPPORTUNITY_TRANSITIONS.restore.to).toBe('CLOSED');
  });
});

describe('assertTransitionAllowed', () => {
  it('allows publish from DRAFT', () => {
    expect(() => assertTransitionAllowed('publish', 'DRAFT')).not.toThrow();
  });

  it('409 OPPORTUNITY_INVALID_TRANSITION for publish from a non-DRAFT status', () => {
    expect(() => assertTransitionAllowed('publish', 'PUBLISHED')).toThrow(
      expect.objectContaining({ code: 'OPPORTUNITY_INVALID_TRANSITION' }),
    );
  });

  it('allows close from PUBLISHED only', () => {
    expect(() => assertTransitionAllowed('close', 'PUBLISHED')).not.toThrow();
    expect(() => assertTransitionAllowed('close', 'DRAFT')).toThrow();
    expect(() => assertTransitionAllowed('close', 'CLOSED')).toThrow();
  });

  it('allows archive from CLOSED only', () => {
    expect(() => assertTransitionAllowed('archive', 'CLOSED')).not.toThrow();
    expect(() => assertTransitionAllowed('archive', 'PUBLISHED')).toThrow();
  });

  it('allows restore from ARCHIVED only', () => {
    expect(() => assertTransitionAllowed('restore', 'ARCHIVED')).not.toThrow();
    expect(() => assertTransitionAllowed('restore', 'CLOSED')).toThrow();
  });

  it('the thrown error carries from/to/allowedFrom details', () => {
    try {
      assertTransitionAllowed('close', 'DRAFT');
      expect.unreachable();
    } catch (err) {
      expect(err).toMatchObject({
        code: 'OPPORTUNITY_INVALID_TRANSITION',
        details: { from: 'DRAFT', to: 'CLOSED', allowedFrom: ['PUBLISHED'] },
      });
    }
  });
});
