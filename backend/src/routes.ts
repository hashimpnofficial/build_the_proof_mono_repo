import { Router } from 'express';

export const routes = Router();

import { applicationRoutes } from './modules/application/application.routes.js';
import { proofTemplateRoutes } from './modules/proof-template/proof-template.routes.js';

// Feature modules mount themselves here as their tickets land.
routes.use('/api/v1', applicationRoutes);
routes.use('/proof-templates', proofTemplateRoutes);
