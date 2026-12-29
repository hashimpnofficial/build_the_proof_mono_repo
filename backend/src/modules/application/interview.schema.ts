import { z } from 'zod';
import { InterviewType, InterviewStatus } from '@prisma/client';

export const interviewIdParam = z.object({
  id: z.string().guid(),
  interviewId: z.string().guid(),
});

/** Candidates open this from their page, so only a real https address is accepted. */
const meetingUrl = z.string().trim().max(1000).refine(
  (value) => { try { return new URL(value).protocol === 'https:'; } catch { return false; } },
  { message: 'Enter a link that starts with https://' },
);

export const createInterviewBody = z.object({
  scheduledAt: z.string().datetime(),
  durationMinutes: z.number().int().min(15).max(480),
  type: z.nativeEnum(InterviewType),
  location: z.string().trim().max(1000).optional(),
  meetingUrl: meetingUrl.optional(),
  instructions: z.string().trim().max(1000).optional(), // the candidate reads this
  notes: z.string().trim().max(2000).optional(), // internal
}).strict();

export const updateInterviewBody = z.object({
  scheduledAt: z.string().datetime().optional(),
  durationMinutes: z.number().int().min(15).max(480).optional(),
  type: z.nativeEnum(InterviewType).optional(),
  location: z.string().trim().max(1000).nullable().optional(),
  meetingUrl: meetingUrl.nullable().optional(),
  instructions: z.string().trim().max(1000).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  status: z.nativeEnum(InterviewStatus).optional(),
}).strict();
