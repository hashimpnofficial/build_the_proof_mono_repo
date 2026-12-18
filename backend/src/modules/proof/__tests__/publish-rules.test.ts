import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../proof.repository.js', () => ({ findById: vi.fn(), update: vi.fn() }));

import { createProofBody } from '../proof.schema.js';
import { assertPublishable } from '../proof.service.js';

const link = { kind: 'LINK', objectId: null, object: null };
const ready = { title: 'Pocket budget', summary: 'Budgeting for flatmates', description: '', skillCategoryId: 'c', skills: [{}], files: [link], contentBlocks: [] };

describe('publish rules', () => {
  it('publishes with a skill and some work: no title, summary, category or description is needed', () => {
    expect(() => assertPublishable(ready as never)).not.toThrow();
    for (const patch of [{ description: null }, { title: '' }, { title: 'abc' }, { summary: '' }, { skillCategoryId: null }, { title: '', summary: '', skillCategoryId: null }]) {
      expect(() => assertPublishable({ ...ready, ...patch } as never)).not.toThrow();
    }
  });

  it('still requires the rest', () => {
    for (const patch of [{ skills: [] }, { files: [] }]) {
      expect(() => assertPublishable({ ...ready, ...patch } as never)).toThrow();
    }
  });

  it('accepts the new proof types and the older ones existing proofs carry', () => {
    for (const proofType of ['DOCUMENT', 'PRESENTATION', 'IMAGE', 'VIDEO', 'AUDIO', 'CODE_REPOSITORY', 'WEBSITE', 'DATA_ANALYTICS', 'OTHER', 'PROJECT', 'CASE_STUDY']) {
      expect(createProofBody.safeParse({ proofType }).success, proofType).toBe(true);
    }
    expect(createProofBody.safeParse({ proofType: 'SPREADSHEET' }).success).toBe(false);
  });
});
