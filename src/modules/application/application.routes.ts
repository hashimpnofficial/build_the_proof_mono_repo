import { Router } from 'express';
import { requireAuth, requireCompanyRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as ctrl from './application.controller.js';
import * as s from './application.schema.js';

export const applicationRoutes = Router();

applicationRoutes.post('/opportunities/:opportunityId/applications',
  requireAuth,
  validate({ params: s.opportunityIdParam, body: s.createApplicationBody }),
  ctrl.createApplication);

applicationRoutes.post('/applications/:id/stage',
  requireAuth,
  validate({ params: s.applicationIdParam, body: s.stageTransitionBody }),
  ctrl.updateStage);

applicationRoutes.post('/applications/:id/reject',
  requireAuth,
  validate({ params: s.applicationIdParam, body: s.rejectApplicationBody }),
  ctrl.rejectApplication);

applicationRoutes.post('/applications/bulk-stage',
  requireAuth,
  validate({ body: s.bulkStageBody }),
  ctrl.bulkStage);

applicationRoutes.get('/companies/:companyId/applications',
  requireAuth,
  requireCompanyRole('VIEWER'),
  validate({ params: s.companyIdParam, query: s.companyApplicationsQuery }),
  ctrl.listCompanyApplications);

applicationRoutes.get('/companies/:companyId/applications/stage-counts',
  requireAuth,
  requireCompanyRole('VIEWER'),
  validate({ params: s.companyIdParam, query: s.stageCountsQuery }),
  ctrl.getStageCounts);

applicationRoutes.get('/applications',
  requireAuth,
  validate({ query: s.builderApplicationsQuery }),
  ctrl.listBuilderApplications);

applicationRoutes.get('/applications/:id',
  requireAuth,
  validate({ params: s.applicationIdParam }),
  ctrl.getApplicationById);

applicationRoutes.post('/applications/:id/proofs',
  requireAuth,
  validate({ params: s.applicationIdParam, body: s.attachProofsBody }),
  ctrl.attachProofs);

applicationRoutes.delete('/applications/:id/proofs/:attachmentId',
  requireAuth,
  validate({ params: s.attachmentIdParam }),
  ctrl.detachProof);

applicationRoutes.post('/applications/:id/withdraw',
  requireAuth,
  validate({ params: s.applicationIdParam }),
  ctrl.withdrawApplication);

applicationRoutes.patch('/applications/:id/notes',
  requireAuth,
  validate({ params: s.applicationIdParam, body: s.updateNotesBody }),
  ctrl.updateNotes);

applicationRoutes.get('/applications/:id/history',
  requireAuth,
  validate({ params: s.applicationIdParam }),
  ctrl.getHistory);
