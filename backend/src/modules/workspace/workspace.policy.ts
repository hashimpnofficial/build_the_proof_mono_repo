import type { Actor } from '@/types/actor.js';
import type { ChallengeStatus } from '@prisma/client';
import { hasCompanyRole } from '@/lib/policy.js';
import { ForbiddenError } from '@/lib/errors.js';

export function assertCompanyAccess(actor: Actor, companyId: string, write = false) {
  if (!hasCompanyRole(actor, companyId, write ? 'RECRUITER' : 'VIEWER')) throw new ForbiddenError('COMPANY_FORBIDDEN');
}

/** A hiring chat is open to its builder and the company's recruiters; a direct chat to its two builders. */
export function canReadConversation(actor: Actor, conversation: { companyId: string | null; builderId: string; peerId?: string | null }) {
  if (actor.userId === conversation.builderId || (conversation.peerId && actor.userId === conversation.peerId)) return true;
  return Boolean(conversation.companyId && hasCompanyRole(actor, conversation.companyId, 'RECRUITER'));
}

export function experienceYears(entries: Array<{ startDate: Date; endDate: Date | null }>, now = new Date()) {
  const intervals = entries.map(e => [e.startDate.getTime(), Math.min((e.endDate ?? now).getTime(), now.getTime())])
    .filter(([start, end]) => start !== undefined && end !== undefined && end > start)
    .sort((a, b) => a[0]! - b[0]!);
  let total = 0, start = 0, end = 0;
  for (const interval of intervals) {
    const a = interval[0]!, b = interval[1]!;
    if (a > end) { total += end - start; start = a; end = b; }
    else end = Math.max(end, b);
  }
  return Math.floor((total + end - start) / (365.25 * 86400000));
}

const transitions: Record<string, Partial<Record<ChallengeStatus, ChallengeStatus>>> = {
  publish: { DRAFT: 'UPCOMING' },
  start: { UPCOMING: 'LIVE' },
  close: { LIVE: 'SUBMISSIONS_CLOSED' },
  judge: { SUBMISSIONS_CLOSED: 'JUDGING' },
  announce: { SUBMISSIONS_CLOSED: 'RESULTS_ANNOUNCED', JUDGING: 'RESULTS_ANNOUNCED' },
  complete: { RESULTS_ANNOUNCED: 'COMPLETED' },
  archive: { RESULTS_ANNOUNCED: 'ARCHIVED', COMPLETED: 'ARCHIVED' },
};

export function challengeTransition(status: ChallengeStatus, action: string): ChallengeStatus | null {
  return transitions[action]?.[status] ?? null;
}

export const CHALLENGE_VISIBLE_STATUSES: ChallengeStatus[] = [
  'UPCOMING',
  'LIVE',
  'SUBMISSIONS_CLOSED',
  'JUDGING',
  'RESULTS_ANNOUNCED',
  'COMPLETED',
];

export function isChallengePublic(status: ChallengeStatus) {
  return CHALLENGE_VISIBLE_STATUSES.includes(status);
}

export function challengeResultsDelayed(challenge: {
  deadline: Date | null;
  resultsDueAt: Date | null;
  resultsPublishedAt: Date | null;
  status: ChallengeStatus;
}, now = new Date()) {
  if (challenge.resultsPublishedAt || challenge.status === 'RESULTS_ANNOUNCED' || challenge.status === 'COMPLETED') return false;
  const due = challenge.resultsDueAt ?? (challenge.deadline ? new Date(challenge.deadline.getTime() + 7 * 86400000) : null);
  return Boolean(due && due.getTime() < now.getTime() && challenge.status !== 'DRAFT' && challenge.status !== 'ARCHIVED');
}

export type ParticipationStatus = 'JOINED' | 'SUBMITTED' | 'UNDER_REVIEW' | 'SHORTLISTED' | 'WINNER' | 'NOT_SELECTED';

/**
 * What a builder is allowed to see about their own standing (PRD section 10:
 * Joined, Submitted, Under Review, Shortlisted, Winner or Not Selected).
 * Winner and Not Selected stay hidden until the company publishes results,
 * because submissions are company-only until then.
 */
export function participationStatus(
  challengeStatus: ChallengeStatus,
  submission: { status: string; winnerRank: number | null } | null,
): ParticipationStatus {
  if (!submission) return 'JOINED';
  const published = challengeStatus === 'RESULTS_ANNOUNCED' || challengeStatus === 'COMPLETED' || challengeStatus === 'ARCHIVED';
  if (published) {
    if (submission.status === 'WINNER' || submission.winnerRank !== null) return 'WINNER';
    return submission.status === 'SHORTLISTED' ? 'SHORTLISTED' : 'NOT_SELECTED';
  }
  if (submission.status === 'DISQUALIFIED' || submission.status === 'NOT_SELECTED') return 'UNDER_REVIEW';
  if (submission.status === 'SHORTLISTED') return 'SHORTLISTED';
  if (submission.status === 'WINNER') return 'UNDER_REVIEW';
  return challengeStatus === 'SUBMISSIONS_CLOSED' || challengeStatus === 'JUDGING' ? 'UNDER_REVIEW' : 'SUBMITTED';
}
