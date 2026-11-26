import { z } from 'zod';
import { InterviewType, InterviewStatus } from '@prisma/client';

export const interviewIdParam = z.object({
  id: z.string().guid(),
  interviewId: z.string().guid(),
});

export const createInterviewBody = z.object({
  scheduledAt: z.string().datetime(),
  durationMinutes: z.number().int().min(15).max(480),
  type: z.nativeEnum(InterviewType),
  location: z.string().trim().max(1000).optional(),
  notes: z.string().trim().max(2000).optional(),
}).strict();

export const updateInterviewBody = z.object({
  scheduledAt: z.string().datetime().optional(),
  durationMinutes: z.number().int().min(15).max(480).optional(),
  type: z.nativeEnum(InterviewType).optional(),
  location: z.string().trim().max(1000).optional(),
  notes: z.string().trim().max(2000).optional(),
  status: z.nativeEnum(InterviewStatus).optional(),
}).strict();
