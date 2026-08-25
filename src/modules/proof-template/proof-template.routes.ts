import { Router } from 'express';
import { requireAuth } from '@/middleware/authorize.js';
import { proofTemplateController } from './proof-template.controller.js';

export const proofTemplateRoutes = Router();

// GET /proof-templates
// Active templates, ordered. Read-only to all authenticated users.
proofTemplateRoutes.get('/', requireAuth, proofTemplateController.getActiveTemplates.bind(proofTemplateController));
