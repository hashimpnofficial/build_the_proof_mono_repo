import type { Actor } from '@/types/actor.js';
import type { Application, Opportunity, Company, User } from '@prisma/client';
import { hasCompanyRole } from '@/modules/company/company.policy.js';

type ApplicationWithRelations = Application & { opportunity: Opportunity };

export function canApply(actor: Actor): boolean {
  return actor.platformRole === 'BUILDER';
}

export function canViewApplicationCompanySide(actor: Actor, application: ApplicationWithRelations): boolean {
  if (actor.platformRole === 'ADMIN') return true;
  return hasCompanyRole(actor, application.opportunity.companyId, 'VIEWER');
}

export function canManageApplicationStage(actor: Actor, application: ApplicationWithRelations): boolean {
  if (actor.platformRole === 'ADMIN') return true;
  if (hasCompanyRole(actor, application.opportunity.companyId, 'RECRUITER')) return true;
  return application.opportunity.hiringManagerId === actor.userId &&
         hasCompanyRole(actor, application.opportunity.companyId, 'HIRING_MANAGER');
}

export function isApplicant(actor: Actor, application: Application): boolean {
  return actor.userId === application.builderId;
}

export function canViewApplicationBuilderSide(actor: Actor, application: Application): boolean {
  return isApplicant(actor, application);
}
