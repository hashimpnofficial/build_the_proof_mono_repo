import { prisma } from '@/lib/prisma.js';
import type { Prisma } from '@prisma/client';

export async function createInterview(data: Prisma.InterviewScheduleUncheckedCreateInput) {
  return prisma.interviewSchedule.create({ data });
}

export async function updateInterview(id: string, data: Prisma.InterviewScheduleUncheckedUpdateInput) {
  return prisma.interviewSchedule.update({
    where: { id },
    data,
  });
}

export async function deleteInterview(id: string) {
  return prisma.interviewSchedule.delete({ where: { id } });
}

export async function findInterviewById(id: string) {
  return prisma.interviewSchedule.findUnique({
    where: { id },
    include: {
      application: {
        include: { opportunity: true }
      }
    }
  });
}

export async function listInterviewsByApplication(applicationId: string) {
  return prisma.interviewSchedule.findMany({
    where: { applicationId },
    orderBy: { scheduledAt: 'asc' },
  });
}

export async function listInterviewsByCompany(companyId: string) {
  return prisma.interviewSchedule.findMany({
    where: {
      application: {
        opportunity: { companyId },
      },
    },
    include: {
      application: {
        include: {
          builder: true,
          opportunity: true,
        }
      }
    },
    orderBy: { scheduledAt: 'asc' },
  });
}
