import type { Proof, ProofSkill, SkillCategory, Skill, ProofFile } from '@prisma/client';

export type ProofFull = Proof & {
  skillCategory: SkillCategory | null;
  skills: (ProofSkill & { skill: Skill })[];
  files: ProofFile[];
  /** Only the owner's list asks for this. */
  metric?: { views: number } | null;
};

export function toProofDto(proof: ProofFull) {
  return {
    id: proof.id,
    proofType: proof.proofType,
    clientType: proof.clientType,
    clientName: proof.clientName,
    showClientName: proof.showClientName,
    durationText: proof.durationText,
    approach: proof.approach,
    solution: proof.solution,
    keyOutcomes: proof.keyOutcomes,
    methods: proof.methods,
    visibility: proof.visibility,
    ownerId: proof.ownerId,
    slug: proof.slug,
    title: proof.title,
    summary: proof.summary,
    description: proof.description,
    status: proof.status,
    templateId: proof.templateId,
    roleTitle: proof.roleTitle,
    challenge: proof.challenge,
    contribution: proof.contribution,
    outcome: proof.outcome,
    timelineStart: proof.timelineStart,
    timelineEnd: proof.timelineEnd,
    tools: proof.tools,
    contentBlocks: proof.contentBlocks,
    coverObjectId: proof.coverObjectId,
    ...(proof.metric !== undefined && { views: proof.metric?.views ?? 0 }),
    createdAt: proof.createdAt,
    updatedAt: proof.updatedAt,
    submittedAt: proof.submittedAt,
    publishedAt: proof.publishedAt,
    skillCategory: proof.skillCategory ? {
      id: proof.skillCategory.id,
      name: proof.skillCategory.name,
    } : null,
    skills: proof.skills.map(ps => ({
      id: ps.skill.id,
      name: ps.skill.name,
    })),
    files: proof.files.map(f => ({
      id: f.id,
      kind: f.kind,
      objectId: f.objectId,
      url: f.url,
      label: f.label,
      description: f.description,
      presentation: f.presentation,
      sortOrder: f.sortOrder,
    })),
  };
}

export function toPublicProofDto(proof: ProofFull) {
  // Same as toProofDto for now, but explicit separation allows
  // divergence in future tickets (e.g. omitting draft specific data)
  return toProofDto(proof);
}
