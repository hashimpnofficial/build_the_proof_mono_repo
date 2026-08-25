import { prisma } from '@/lib/prisma.js';
import type { ProofTemplate } from '@prisma/client';

export class ProofTemplateRepository {
  async getActiveTemplates(): Promise<ProofTemplate[]> {
    return prisma.proofTemplate.findMany({
      where: { isActive: true },
      orderBy: { orderIndex: 'asc' },
    });
  }
}

export const proofTemplateRepository = new ProofTemplateRepository();
