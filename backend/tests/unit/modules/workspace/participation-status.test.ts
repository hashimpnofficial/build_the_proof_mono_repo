import { describe, expect, it } from 'vitest';
import { participationStatus } from '@/modules/workspace/workspace.policy.js';

const sub = (status: string, winnerRank: number | null = null) => ({ status, winnerRank });

describe('participationStatus', () => {
  it('is Joined until a submission exists', () => {
    expect(participationStatus('LIVE', null)).toBe('JOINED');
    expect(participationStatus('UPCOMING', null)).toBe('JOINED');
    expect(participationStatus('RESULTS_ANNOUNCED', null)).toBe('JOINED');
  });

  it('is Submitted while the challenge is open and Under Review once submissions close', () => {
    expect(participationStatus('LIVE', sub('SUBMITTED'))).toBe('SUBMITTED');
    expect(participationStatus('SUBMISSIONS_CLOSED', sub('SUBMITTED'))).toBe('UNDER_REVIEW');
    expect(participationStatus('JUDGING', sub('SUBMITTED'))).toBe('UNDER_REVIEW');
  });

  it('shows Shortlisted as soon as the company shortlists, since the builder is notified', () => {
    expect(participationStatus('LIVE', sub('SHORTLISTED'))).toBe('SHORTLISTED');
    expect(participationStatus('JUDGING', sub('SHORTLISTED'))).toBe('SHORTLISTED');
  });

  it('never reveals a winner or a rejection before results are published', () => {
    expect(participationStatus('JUDGING', sub('WINNER', 1))).toBe('UNDER_REVIEW');
    expect(participationStatus('SUBMISSIONS_CLOSED', sub('DISQUALIFIED'))).toBe('UNDER_REVIEW');
    expect(participationStatus('JUDGING', sub('NOT_SELECTED'))).toBe('UNDER_REVIEW');
  });

  it('resolves to Winner, Shortlisted (finalist) or Not Selected after results are published', () => {
    for (const status of ['RESULTS_ANNOUNCED', 'COMPLETED'] as const) {
      expect(participationStatus(status, sub('WINNER', 2))).toBe('WINNER');
      expect(participationStatus(status, sub('SHORTLISTED'))).toBe('SHORTLISTED');
      expect(participationStatus(status, sub('SUBMITTED'))).toBe('NOT_SELECTED');
      expect(participationStatus(status, sub('DISQUALIFIED'))).toBe('NOT_SELECTED');
    }
  });
});
