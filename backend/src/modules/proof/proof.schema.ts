import { z } from 'zod';
import { patchOf } from '@/lib/validators.js';
import { ProofStatus, ProofVisibility } from '@prisma/client';
export const proofIdParam = z.object({ id: z.string().guid() });
const httpsUrl = z.string().url().max(2000).refine(url => new URL(url).protocol === 'https:', 'Use an HTTPS URL');
const blockId = z.string().min(1).max(100);
const caption = z.string().max(500).optional();
// Blocks touch unless the builder asks for a gap. The editor sets it the same on every block.
const gap = z.boolean().optional();
/** An image's or a video's width divided by its height, so a page can keep its shape before it loads. */
const ratio = z.number().min(0.01).max(100).optional();
export const contentBlock = z.discriminatedUnion('type', [
  z.object({ id: z.string().min(1).max(100), type: z.literal('heading'), value: z.string().max(300), gap }).strict(),
  z.object({ id: z.string().min(1).max(100), type: z.literal('text'), value: z.string().max(10000), heading: z.string().max(300).optional(), gap }).strict(),
  z.object({ id: z.string().min(1).max(100), type: z.literal('image'), objectId: z.string().guid(), ratio, caption: z.string().max(500).optional(), gap }).strict(),
  // A video block holds a link (url) or an uploaded file (objectId), never both. A discriminated
  // union member cannot carry a refinement, so proof.service.validateBlocks enforces that rule.
  z.object({ id: z.string().min(1).max(100), type: z.literal('video'), url: httpsUrl.optional(), objectId: z.string().guid().optional(), ratio, caption: z.string().max(500).optional(), gap }).strict(),
  z.object({ id: blockId, type: z.literal('grid'), items: z.array(z.object({ objectId: z.string().guid(), caption, ratio }).strict()).min(2).max(10), gap }).strict(),
  // Any upload that is not an image or a video: PDFs, slides, spreadsheets, archives.
  z.object({ id: blockId, type: z.literal('file'), objectId: z.string().guid(), caption, gap }).strict(),
  z.object({ id: blockId, type: z.literal('link'), url: httpsUrl, title: z.string().trim().max(120).optional(), note: z.string().trim().max(500).optional(), display: z.enum(['site', 'link']).optional(), gap }).strict(),
]);
export const createProofBody = z.object({
  title: z.string().trim().max(100).default(''),
  summary: z.string().trim().max(200).default(''),
  description: z.string().trim().max(5000).default(''),
  skillCategoryId: z.string().guid().nullable().optional(),
  skillIds: z.array(z.string().guid()).max(10).refine(ids => new Set(ids).size === ids.length, 'Duplicate skills are not allowed').default([]),
  templateId: z.string().guid().optional(),
  // The first nine are what the editor offers; the last five are older types that existing proofs
  // still carry, accepted so those proofs keep saving.
  proofType: z.enum([
    'DOCUMENT', 'PRESENTATION', 'IMAGE', 'VIDEO', 'AUDIO', 'CODE_REPOSITORY', 'WEBSITE', 'DATA_ANALYTICS', 'OTHER',
    'PROJECT', 'CASE_STUDY', 'DESIGN_SYSTEM', 'CAMPAIGN', 'RESEARCH',
  ]).optional(),
  clientType: z.string().trim().max(100).optional(),
  clientName: z.string().trim().max(200).optional(),
  showClientName: z.boolean().optional(),
  durationText: z.string().trim().max(200).optional(),
  roleTitle: z.string().trim().max(100).optional(),
  challenge: z.string().trim().max(2000).optional(),
  contribution: z.string().trim().max(2000).optional(),
  outcome: z.string().trim().max(2000).optional(),
  approach: z.string().trim().max(2000).optional(),
  solution: z.string().trim().max(2000).optional(),
  keyOutcomes: z.string().trim().max(2000).optional(),
  methods: z.string().trim().max(2000).optional(),
  timelineStart: z.string().datetime().optional(),
  timelineEnd: z.string().datetime().optional(),
  tools: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  visibility: z.nativeEnum(ProofVisibility).optional(),
  contentBlocks: z.array(contentBlock).max(100).optional(),
  // An uploaded image used only as the cover. Null goes back to the first image on the page.
  coverObjectId: z.string().guid().nullable().optional(),
  sourceChallengeId: z.string().trim().optional().nullable(),
  sourceChallengeTag: z.string().trim().max(100).optional().nullable(),
}).strict();
export type CreateProofInput = z.infer<typeof createProofBody>;
export const updateProofBody = patchOf(createProofBody).strict();
export const proofQuery = z.object({
  status: z.union([z.nativeEnum(ProofStatus), z.array(z.nativeEnum(ProofStatus))]).optional(),
  skillCategoryId: z.string().guid().optional(),
  skillId: z.union([z.string().guid(), z.array(z.string().guid())]).optional(),
  q: z.string().trim().min(2).max(100).optional(),
  sort: z.enum(['createdAt', 'updatedAt', 'publishedAt']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().guid().optional(),
});
