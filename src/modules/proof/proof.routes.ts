import { Router } from 'express';
import { requireAuth, requirePlatformRole } from '@/middleware/authorize.js';
import { validate } from '@/middleware/validate.js';
import * as s from './proof.schema.js';
import * as es from './proof-evidence.schema.js';

export function createProofRoutes(ctrl: any, publicCtrl?: any) {
  const routes = Router();

  routes.post('/',
    requireAuth,
    requirePlatformRole('BUILDER'),
    validate({ body: s.createProofBody }),
    ctrl.createProof);

  routes.get('/',
    requireAuth,
    validate({ query: s.proofQuery }),
    ctrl.listProofs);

  routes.get('/:id',
    requireAuth,
    validate({ params: s.proofIdParam }),
    ctrl.getProof);

  routes.patch('/:id',
    requireAuth,
    validate({ params: s.proofIdParam, body: s.updateProofBody }),
    ctrl.updateProof);

  routes.delete('/:id',
    requireAuth,
    validate({ params: s.proofIdParam }),
    ctrl.deleteProof);

  // Evidence Routes
  routes.post('/:id/files/upload-url',
    requireAuth,
    validate({ params: s.proofIdParam, body: es.uploadUrlBody }),
    ctrl.createUploadUrl);

  routes.post('/:id/files/:objectId/complete',
    requireAuth,
    validate({ params: s.proofIdParam, ...es.objectIdParam, body: es.completeUploadBody }),
    ctrl.completeUpload);

  routes.post('/:id/links',
    requireAuth,
    validate({ params: s.proofIdParam, body: es.addLinkBody }),
    ctrl.addLink);

  routes.delete('/:id/files/:fileId',
    requireAuth,
    validate({ params: s.proofIdParam, ...es.fileIdParam }),
    ctrl.removeEvidence);

  routes.patch('/:id/files/order',
    requireAuth,
    validate({ params: s.proofIdParam, body: es.reorderBody }),
    ctrl.reorderEvidence);

  routes.post('/:id/submit',
    requireAuth,
    validate({ params: s.proofIdParam }),
    ctrl.submitProof);

  if (publicCtrl) {
    routes.post('/:id/save',
      requireAuth,
      validate({ params: s.proofIdParam }),
      publicCtrl.saveProof);

    routes.delete('/:id/save',
      requireAuth,
      validate({ params: s.proofIdParam }),
      publicCtrl.unsaveProof);
  }

  return routes;
}
