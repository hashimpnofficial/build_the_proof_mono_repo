import type { Proof, ProofSkill, SkillCategory, Skill, ProofFile } from '@prisma/client';

export type ProofFull = Proof & {
  skillCategory: SkillCategory;
  skills: (ProofSkill & { skill: Skill })[];
  files: ProofFile[];
};

export function toProofDto(proof: ProofFull) {
  return {
    id: proof.id,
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
    createdAt: proof.createdAt,
    updatedAt: proof.updatedAt,
    submittedAt: proof.submittedAt,
    verifiedAt: proof.verifiedAt,
    skillCategory: {
      id: proof.skillCategory.id,
      name: proof.skillCategory.name,
    },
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
      sortOrder: f.sortOrder,
    })),
  };
}

export function toPublicProofDto(proof: ProofFull) {
  // Same as toProofDto for now, but explicit separation allows
  // divergence in future tickets (e.g. omitting draft specific data)
  return toProofDto(proof);
}
