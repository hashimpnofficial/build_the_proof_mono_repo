import type { PublicProofEntity } from './proof-public.repository.js';

export function toPublicProofDto(entity: PublicProofEntity) {
  return {
    id: entity.id,
    slug: entity.slug,
    title: entity.title,
    summary: entity.summary,
    description: entity.description,
    skillCategoryId: entity.skillCategoryId,
    roleTitle: entity.roleTitle,
    challenge: entity.challenge,
    contribution: entity.contribution,
    outcome: entity.outcome,
    timelineStart: entity.timelineStart?.toISOString() ?? null,
    timelineEnd: entity.timelineEnd?.toISOString() ?? null,
    tools: entity.tools,
    verifiedAt: entity.verifiedAt?.toISOString() ?? null,
    status: entity.status,
    owner: {
      username: entity.owner.builderProfile?.username ?? null,
      avatarObjectId: entity.owner.builderProfile?.avatarObjectId ?? null,
      visibility: entity.owner.builderProfile?.visibility ?? 'PUBLIC',
    },
    skills: entity.skills.map(s => ({
      id: s.skill.id,
      slug: s.skill.slug,
      name: s.skill.name,
    })),
    files: entity.files.map(f => ({
      id: f.id,
      kind: f.kind,
      objectId: f.objectId,
      url: f.url,
      label: f.label,
      sortOrder: f.sortOrder,
    })),
    metrics: {
      views: entity.metric?.views ?? 0,
      bookmarks: entity.metric?.bookmarks ?? 0,
      shares: entity.metric?.shares ?? 0,
    }
  };
}
