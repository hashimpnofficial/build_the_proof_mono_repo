import type { Actor } from '@/types/actor.js';
import { hasCompanyRole } from '@/lib/policy.js';
import { ForbiddenError } from '@/lib/errors.js';

export function assertCompanyAccess(actor: Actor, companyId: string, write = false) {
  if (!hasCompanyRole(actor, companyId, write ? 'RECRUITER' : 'VIEWER')) throw new ForbiddenError('COMPANY_FORBIDDEN');
}

export function canReadConversation(actor: Actor, conversation: { companyId: string; builderId: string }) {
  return actor.userId === conversation.builderId || hasCompanyRole(actor, conversation.companyId, 'RECRUITER');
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

export function challengeTransition(status: string, action: string) {
  const transitions: Record<string, Record<string, string>> = {
    publish: { DRAFT: 'PUBLISHED' }, close: { PUBLISHED: 'CLOSED' },
    complete: { CLOSED: 'COMPLETED' }, archive: { CLOSED: 'ARCHIVED', COMPLETED: 'ARCHIVED' },
  };
  return transitions[action]?.[status] ?? null;
}
