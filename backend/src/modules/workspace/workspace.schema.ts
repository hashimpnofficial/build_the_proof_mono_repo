import { z } from 'zod';
import { patchOf } from '@/lib/validators.js';

export const pageQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), cursor: z.string().guid().optional() });
export const challengeBody = z.object({
  title: z.string().trim().min(5).max(160),
  startsAt: z.string().datetime().nullable().optional(),
  deadline: z.string().datetime().nullable().optional(),
  resultsDueAt: z.string().datetime().nullable().optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).default('PUBLIC'),
  format: z.enum(['STANDARD', 'SPRINT']).default('STANDARD'),
  linkedOpportunityId: z.string().guid().nullable().optional(),
  brief: z.object({
    type: z.string().max(80).default('Design challenge'),
    category: z.string().max(80).default(''),
    skills: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
    objective: z.string().max(4000).default(''),
    requirements: z.string().max(10000).default(''),
    deliverables: z.string().max(4000).default(''),
    criteria: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
    rewards: z.array(z.object({ rank: z.number().int().min(1).max(20), label: z.string().max(160), amount: z.number().int().min(0).optional(), currency: z.string().length(3).default('INR') })).max(20).default([]),
    location: z.string().max(160).default('Remote'),
    experience: z.string().max(80).default('Open to all'),
  }).strict(),
}).strict();
export const challengePatchBody = patchOf(challengeBody);
export const messageBody = z.object({
  text: z.string().trim().max(5000).default(''),
  clientMessageId: z.string().guid(),
  attachmentObjectIds: z.array(z.string().guid()).max(5).default([]),
}).strict().refine(value => value.text.length > 0 || value.attachmentObjectIds.length > 0, { message: 'Write a message or attach a file.', path: ['text'] });
export const attachmentUploadBody = z.object({ filename: z.string().max(255), mimeType: z.string().max(120), sizeBytes: z.number().int().positive() }).strict();
export const notificationPreferences = z.object({
  applications: z.boolean().default(true), messages: z.boolean().default(true), challenges: z.boolean().default(true),
  email: z.boolean().default(true),
}).strict();
