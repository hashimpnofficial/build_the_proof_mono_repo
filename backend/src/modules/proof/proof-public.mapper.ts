import { placedFiles } from '@/lib/content-blocks.js';
import type { PublicProofEntity } from './proof-public.repository.js';

export function toPublicProofDto(entity: PublicProofEntity) {
  return {
    id: entity.id,
    slug: entity.slug,
    title: entity.title,
    summary: entity.summary,
    description: entity.description,
    skillCategoryId: entity.skillCategoryId,
    skillCategory: entity.skillCategory ? {id:entity.skillCategory.id,name:entity.skillCategory.name,slug:entity.skillCategory.slug} : null,
    proofType: entity.proofType,
    clientType: entity.clientType,
    showClientName: entity.showClientName,
    durationText: entity.durationText,
    approach: entity.approach,
    solution: entity.solution,
    keyOutcomes: entity.keyOutcomes,
    methods: entity.methods,
    visibility: entity.visibility,
    clientName: entity.showClientName ? entity.clientName : null,
    roleTitle: entity.roleTitle,
    challenge: entity.challenge,
    contribution: entity.contribution,
    outcome: entity.outcome,
    timelineStart: entity.timelineStart?.toISOString() ?? null,
    timelineEnd: entity.timelineEnd?.toISOString() ?? null,
    tools: entity.tools,
    contentBlocks: entity.contentBlocks,
    publishedAt: entity.publishedAt?.toISOString() ?? null,
    status: entity.status,
    owner: {
      displayName: entity.owner.displayName,
      username: entity.owner.builderProfile?.username ?? null,
      avatarObjectId: entity.owner.builderProfile?.avatarObjectId ?? null,
      visibility: entity.owner.builderProfile?.visibility ?? 'PUBLIC',
    },
    skills: entity.skills.map(s => ({
      id: s.skill.id,
      slug: s.skill.slug,
      name: s.skill.name,
    })),
    files: placedFiles(entity.contentBlocks, entity.files).map(f => ({
      id: f.id,
      kind: f.kind,
      objectId: f.objectId,
      url: f.url,
      label: f.label,
      description: f.description,
      presentation: f.presentation,
      sortOrder: f.sortOrder,
      mimeType: f.object?.mimeType ?? null,
      filename: f.object?.originalName ?? null,
      sizeBytes: f.object?.sizeBytes ?? null,
    })),
    metrics: {
      views: entity.metric?.views ?? 0,
      bookmarks: entity.metric?.bookmarks ?? 0,
      shares: entity.metric?.shares ?? 0,
    }
  };
}
