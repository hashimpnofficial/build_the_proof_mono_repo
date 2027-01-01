// Install Express 4 promise error handling before any module constructs a router.
import 'express-async-errors';
import { createLoginRateLimiter, createRefreshRateLimiter } from '@/middleware/rate-limit.js';
import { createBookmarkRoutes } from '@/modules/workspace/bookmarks.routes.js';
import { Router } from 'express';
import { createWorkspaceRoutes, workspaceFileVisible } from '@/modules/workspace/workspace.routes.js';
import { createModerationRoutes } from '@/modules/moderation/moderation.routes.js';
import { startChallengeScheduler } from '@/modules/workspace/challenge.scheduler.js';
import { loadEnv } from '@/config/env.js';
import { initSentry, captureError } from '@/lib/sentry.js';
import { createPrismaCheckDb } from '@/health/check-db.js';
import { createOutboxSenders, startEmailWorker } from '@/lib/email/outbox.js';
import { createContactRoutes } from '@/modules/contact/contact.routes.js';
import { parseDurationSeconds } from '@/lib/duration.js';
import { createLogger } from '@/lib/logger.js';
import { findActiveMemberships } from '@/lib/memberships.js';
import { findAuthState } from '@/modules/auth/session.repository.js';
import { sessionOrigin } from '@/middleware/session-origin.js';
import { prisma } from '@/lib/prisma.js';
import { createGracefulShutdown } from '@/lib/shutdown.js';
import { createLocalDriver } from '@/lib/storage/local.driver.js';
import { createLocalStorageRoutes } from '@/lib/storage/local-storage.routes.js';
import { startOrphanSweepJob } from '@/lib/storage/orphan-sweep.js';
import { createS3Driver } from '@/lib/storage/s3.driver.js';
import type { StorageService } from '@/lib/storage/storage.service.js';
import { createAuthController } from '@/modules/auth/auth.controller.js';
import * as authRepo from '@/modules/auth/auth.repository.js';
import { createAuthRoutes } from '@/modules/auth/auth.routes.js';
import { createCompanyController } from '@/modules/company/company.controller.js';
import { companyHasHistory, retireCompany } from '@/modules/company/company-retire.js';
import { createCompanyOfficeController } from '@/modules/company/company-office.controller.js';
import { createCompanyOfficeService } from '@/modules/company/company-office.service.js';
import { createCompanyMemberController } from '@/modules/company/company-member.controller.js';
import { createCompanyMemberService } from '@/modules/company/company-member.service.js';
import { createCompanyInviteController } from '@/modules/company/company-invite.controller.js';
import { createCompanyInviteService } from '@/modules/company/company-invite.service.js';
import { createInviteRoutes } from '@/modules/company/invite.routes.js';
import { findByLogoObjectId } from '@/modules/company/company.repository.js';
import { createCompanyRoutes } from '@/modules/company/company.routes.js';
import { createCompanyService } from '@/modules/company/company.service.js';
import { createFileController } from '@/modules/file/file.controller.js';
import { createFileRoutes } from '@/modules/file/file.routes.js';
import { createFileService } from '@/modules/file/file.service.js';
import { isFileInUse } from '@/modules/file/file-usage.js';
import { createConverter } from '@/modules/file/converter.client.js';
import { createPictureJob } from '@/modules/file/picture-job.js';
import { createCamera } from '@/modules/website/camera.client.js';
import { createWebsiteRoutes } from '@/modules/website/website.routes.js';
import { createWebsiteService } from '@/modules/website/website.service.js';
import { createSkillController } from '@/modules/skill/skill.controller.js';
import { createSkillRoutes } from '@/modules/skill/skill.routes.js';
import { createOpportunityController } from '@/modules/opportunity/opportunity.controller.js';
import { createOpportunityRoutes } from '@/modules/opportunity/opportunity.routes.js';
import {
  createOpportunityService,
  countOpportunitiesReferencingOffice,
  hasPublishedOpportunity,
} from '@/modules/opportunity/opportunity.service.js';
import { createOpportunityPublicController } from '@/modules/opportunity/opportunity-public.controller.js';
import { createOpportunityPublicService } from '@/modules/opportunity/opportunity-public.service.js';
import { createOpportunityPublicRoutes } from '@/modules/opportunity/opportunity-public.routes.js';
import { createProofService } from '@/modules/proof/proof.service.js';
import { createProofController } from '@/modules/proof/proof.controller.js';
import { createProofRoutes } from '@/modules/proof/proof.routes.js';
import * as proofCurationService from '@/modules/proof/proof-curation.service.js';
import { createProofCurationController } from '@/modules/proof/proof-curation.controller.js';
import { createProofCurationRoutes } from '@/modules/proof/proof-curation.routes.js';
import { createProofAnalyticsController } from '@/modules/proof/proof-analytics.controller.js';
import { createProofAnalyticsRoutes } from '@/modules/proof/proof-analytics.routes.js';
import { createProofPublicController } from '@/modules/proof/proof-public.controller.js';
import { createProofPublicRoutes } from '@/modules/proof/proof-public.routes.js';
import { createBuilderAvatarRoutes } from '@/modules/builder-profile/builder-avatar.routes.js';
import { createGithubClient } from '@/modules/github/github.client.js';
import { createGithubService } from '@/modules/github/github.service.js';
import { createGithubRoutes } from '@/modules/github/github.routes.js';
import { createBuilderProfileController } from '@/modules/builder-profile/builder-profile.controller.js';
import { createBuilderProfileRoutes } from '@/modules/builder-profile/builder-profile.routes.js';
import { createBuilderPortfolioController } from '@/modules/builder-profile/builder-portfolio.controller.js';
import { createBuilderPortfolioRoutes } from '@/modules/builder-profile/builder-portfolio.routes.js';
import { createBuilderFollowRoutes } from '@/modules/builder-profile/builder-follow.routes.js';
import { createDirectMessageRoutes } from '@/modules/workspace/direct-messages.js';
import { createBuilderResumeService } from '@/modules/builder-profile/builder-resume.service.js';
import { createBuilderResumeController } from '@/modules/builder-profile/builder-resume.controller.js';
import { createBuilderResumeRoutes } from '@/modules/builder-profile/builder-resume.routes.js';
import { applicationRoutes } from '@/modules/application/application.routes.js';
import { viewerContext } from '@/modules/application/application.repository.js';
import { setApplicationFileResolver } from '@/modules/application/application.controller.js';
import { proofTemplateRoutes } from '@/modules/proof-template/proof-template.routes.js';
import { createServer } from '@/server.js';
import type { Actor } from '@/types/actor.js';
import type { StorageObject } from '@prisma/client';

const env = loadEnv();

// Initialise Sentry as early as possible so unhandled rejections and uncaught
// exceptions thrown during boot are also captured.
initSentry({ ...(env.SENTRY_DSN ? { dsn: env.SENTRY_DSN } : {}), environment: env.SENTRY_ENVIRONMENT });

const logger = createLogger({ level: env.LOG_LEVEL });

// Process-level safety net for errors that escape all async handlers.
// express-async-errors patches Express routes, but non-Express async code
// (cron callbacks, Promise chains outside middleware) can still produce
// unhandled rejections. We log + capture + exit to avoid silent corruption.
process.on('unhandledRejection', (reason: unknown) => {
  logger.fatal({ err: reason }, 'unhandledRejection — exiting');
  captureError(reason, { tags: { source: 'unhandledRejection' } });
  process.exit(1);
});

process.on('uncaughtException', (err: Error) => {
  logger.fatal({ err }, 'uncaughtException — exiting');
  captureError(err, { tags: { source: 'uncaughtException' } });
  process.exit(1);
});



const senders = createOutboxSenders(env);


const authController = createAuthController({
  tokenConfig: {
    ...(env.GOOGLE_CLIENT_ID ? {googleClientId:env.GOOGLE_CLIENT_ID} : {}),
    ...(env.GOOGLE_CLIENT_SECRET ? {googleClientSecret:env.GOOGLE_CLIENT_SECRET} : {}),
    googleCallbackUrl:env.GOOGLE_CALLBACK_URL,
    googleAllowedOrigins:env.CORS_ORIGINS,
    jwtAccessSecret: env.JWT_ACCESS_SECRET,
    ...(env.TWO_FACTOR_KEY ? { twoFactorKey: env.TWO_FACTOR_KEY } : {}),
    accessTokenTtlSeconds: parseDurationSeconds(env.ACCESS_TOKEN_TTL),
    refreshTokenTtlSeconds: parseDurationSeconds(env.REFRESH_TOKEN_TTL),
  },
  emailSender: senders.emailSender,
});

let storage: StorageService;
let rootRoutes: Router | undefined;

if (env.STORAGE_DRIVER === 's3') {
  storage = createS3Driver({
    endpoint: env.S3_ENDPOINT!,
    region: env.S3_REGION!,
    bucket: env.S3_BUCKET!,
    ...(env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY ? {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      ...(env.S3_SESSION_TOKEN ? { sessionToken: env.S3_SESSION_TOKEN } : {}),
    } : {}),
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
  });

} else {
  // env.ts refuses STORAGE_DRIVER=local when NODE_ENV=production.
  const localRoutes = Router();
  localRoutes.use('/__local-storage', createLocalStorageRoutes({ rootDir: env.LOCAL_STORAGE_DIR, secret: env.JWT_ACCESS_SECRET }));
  rootRoutes = localRoutes;
  storage = createLocalDriver({
    rootDir: env.LOCAL_STORAGE_DIR,
    baseUrl: `http://localhost:${env.PORT}`,
    secret: env.JWT_ACCESS_SECRET,
  });
}

// COMPANY_LOGO gets its own visibility/in-use rule (files.md Â§"Company logo": public
// once the owning company is verified and not suspended, else owner-or-admin like
// every other purpose) — every other purpose falls through to file.service.ts's default.
async function isVisible({ object, actor }: { object: StorageObject; actor: Actor | null }): Promise<boolean> {
  if (object.purpose === 'COMPANY_MEDIA' || object.purpose === 'CHALLENGE_RESOURCE' || object.purpose === 'PROOF_EVIDENCE' || object.purpose === 'MESSAGE_ATTACHMENT') {
    if (await workspaceFileVisible(object.id, actor)) return true;
  }
  if (object.purpose === 'PROOF_EVIDENCE' || object.purpose === 'PROOF_COVER') {
    const proofFile = await prisma.proofFile.findFirst({ where: { objectId: object.id, proof: { visibility: {in:['PUBLIC','UNLISTED']}, status: { in: ['PUBLISHED', 'FEATURED'] }, archivedAt: null, owner: { status: 'ACTIVE', builderProfile: { visibility: 'PUBLIC' } } } } });
    if (proofFile) return true;
  }
  if (object.purpose === 'AVATAR') {
    const profile = await prisma.builderProfile.findFirst({ where: { avatarObjectId: object.id, visibility: { in: actor?.memberships?.length ? ['PUBLIC', 'COMPANY_ONLY'] : ['PUBLIC'] }, user: { status: 'ACTIVE' } } });
    if (profile) return true;
  }
  if (object.purpose === 'COMPANY_LOGO') {
    const company = await findByLogoObjectId(object.id);
    if (company && !company.isSuspended) return true;
  }
  if (!actor) return false;
  return actor.userId === object.uploadedById;
}

const pictures = env.CONVERTER_URL ? createPictureJob({ storage, converter: createConverter(env.CONVERTER_URL), logger }) : null;
const fileService = createFileService({
  storage,
  bucket: env.S3_BUCKET ?? 'local',
  publicUrlTtlSeconds: env.STORAGE_SIGNED_URL_TTL,
  privateUrlTtlSeconds: env.STORAGE_PRIVATE_URL_TTL,
  isVisible,
  isInUse: isFileInUse,
  ...(pictures ? { onProofFile: () => void pictures.run() } : {}),
});
const websites = env.WEBSITE_CAMERA_URL ? createWebsiteService({
  storage,
  camera: createCamera(env.WEBSITE_CAMERA_URL),
  sign: picture => fileService.resolveUrlFromObject(picture),
  ownHosts: [...env.CORS_ORIGINS, env.BUILDER_APP_URL].map(origin => new URL(origin).hostname).concat(env.COOKIE_DOMAIN ? [`.${env.COOKIE_DOMAIN.replace(/^\./, '')}`] : []),
  logger,
}) : null;
if (websites) fileService.resolveUrl.website = websites.lookup;
const fileController = createFileController({ fileService });
const skillController = createSkillController();
// hasActiveApplications stays at its conservative default (always false)
// until ticket 121 wires the real check.
const companyController = createCompanyController({
  companyService: createCompanyService({ fileService, hasPublishedOpportunity, hasActiveApplications: async companyId => (await prisma.application.count({where:{opportunity:{companyId},withdrawnAt:null,stage:{notIn:["HIRED","REJECTED"]}}})) > 0, hasHistory: companyHasHistory, retire: retireCompany }),
});
const officeController = createCompanyOfficeController({
  officeService: createCompanyOfficeService({ countReferencingOpportunities: countOpportunitiesReferencingOffice }),
});
const memberController = createCompanyMemberController({ memberService: createCompanyMemberService() });
const inviteController = createCompanyInviteController({
  inviteService: createCompanyInviteService({ fileService, inviteEmailSender: senders.inviteEmailSender }),
});
const opportunityController = createOpportunityController({countApplications: id=>prisma.application.count({where:{opportunityId:id,withdrawnAt:null}}), opportunityService: createOpportunityService({ countApplications: async ids => {
    const rows = await prisma.application.groupBy({ by: ["opportunityId", "stage"], where: { opportunityId: { in: ids }, withdrawnAt: null }, _count: true });
    const counts = new Map<string, {total:number;new:number}>();
    for (const row of rows) { const value = counts.get(row.opportunityId) ?? {total:0,new:0}; value.total += row._count; if (row.stage === "APPLIED") value.new += row._count; counts.set(row.opportunityId,value); }
    return counts;
  } }) });
const opportunityPublicController = createOpportunityPublicController({
  opportunityPublicService: createOpportunityPublicService({ fileService, getViewerContext: viewerContext }),
});
const proofController = createProofController({
  resolve:Object.assign((objectId: string)=>fileService.resolveUrl(objectId,true),{fromObject:(object: Pick<StorageObject,"id"|"key"|"status">|null)=>fileService.resolveUrlFromObject(object,true),previews:Boolean(pictures),...(websites?{website:websites.lookup}:{})}),
  privateUrlTtlSeconds: env.STORAGE_PRIVATE_URL_TTL,
  proofService: createProofService({ fileService }),
});
const proofCurationController = createProofCurationController({
  curationService: proofCurationService,
});
const proofAnalyticsController = createProofAnalyticsController();
const proofPublicController = createProofPublicController(fileService.resolveUrl);
const builderProfileController = createBuilderProfileController({ fileService });
const builderPortfolioController = createBuilderPortfolioController(fileService.resolveUrl);
const builderResumeService = createBuilderResumeService({ fileService });
const builderResumeController = createBuilderResumeController({ resumeService: builderResumeService });

const githubKey = env.GITHUB_TOKEN_KEY ?? env.JWT_ACCESS_SECRET;
const githubService = createGithubService({
  client: createGithubClient({ clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET, apiUrl: env.GITHUB_API_URL, oauthUrl: env.GITHUB_OAUTH_URL }),
  stateKey: githubKey,
  tokenKey: githubKey,
  callbackUrl: env.GITHUB_CALLBACK_URL,
  builderAppUrl: env.BUILDER_APP_URL,
});

const apiRoutes = Router();
apiRoutes.use(createContactRoutes(env.CONTACT_EMAIL));
apiRoutes.use(createWorkspaceRoutes(fileService, env.WORKSPACE_ENABLED));
apiRoutes.use(createDirectMessageRoutes());
apiRoutes.use(createModerationRoutes());
apiRoutes.use(createBookmarkRoutes(fileService.resolveUrl));
apiRoutes.use(createWebsiteRoutes(websites));
apiRoutes.use('/auth', createAuthRoutes(authController, {sessionOrigin: sessionOrigin(env.CORS_ORIGINS), ...(process.env.LOCAL_DEMO==='1' && env.NODE_ENV==='development' && ['localhost','127.0.0.1','[::1]'].includes(new URL(env.DATABASE_URL).hostname) && new URL(env.DATABASE_URL).pathname==='/build_proof_demo' ? {login:createLoginRateLimiter({limit:1000}),refresh:createRefreshRateLimiter({limit:3000})} : {})}));
apiRoutes.use(
  '/companies',
  createCompanyRoutes(companyController, officeController, memberController, inviteController, opportunityController),
);
apiRoutes.use(createInviteRoutes(inviteController));
apiRoutes.use('/files', createFileRoutes(fileController));
apiRoutes.use(createSkillRoutes(skillController));
apiRoutes.use(createOpportunityRoutes(opportunityController));
apiRoutes.use(createOpportunityPublicRoutes(opportunityPublicController));
apiRoutes.use('/public/proofs', createProofPublicRoutes(proofPublicController));
apiRoutes.use('/proofs', createProofAnalyticsRoutes(proofAnalyticsController));
apiRoutes.use('/proofs', createProofRoutes(proofController, proofPublicController));
apiRoutes.use('/proofs', createProofCurationRoutes(proofCurationController));
apiRoutes.use('/github', createGithubRoutes(githubService, githubKey));
apiRoutes.use('/builder-profile/resume', createBuilderResumeRoutes(builderResumeController));
apiRoutes.use('/builder-profile/avatar', createBuilderAvatarRoutes(fileService));
apiRoutes.use('/builder-profile', createBuilderProfileRoutes(builderProfileController));
apiRoutes.use(createBuilderPortfolioRoutes(builderPortfolioController));
apiRoutes.use(createBuilderFollowRoutes(fileService.resolveUrl));
setApplicationFileResolver(fileService.resolveUrl);
apiRoutes.use(applicationRoutes);
apiRoutes.use('/proof-templates', proofTemplateRoutes);

const app = createServer({
  env,
  logger,
  checkDb: createPrismaCheckDb(prisma),
  getAuthState: findAuthState,
  getTokenVersion: (userId) => authRepo.findTokenVersion(userId),
  getMemberships: (userId) => findActiveMemberships(userId),
  routes: apiRoutes,
  ...(rootRoutes ? { rootRoutes } : {}),
});

await createPrismaCheckDb(prisma)();
const stopEmailWorker = startEmailWorker(env, logger);
const stopChallengeScheduler = startChallengeScheduler(logger);
startOrphanSweepJob(storage, logger);
const stopPictures = pictures?.start() ?? (() => {});
const stopWebsites = websites?.start() ?? (() => {});

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'server listening');
});

const shutdown = createGracefulShutdown({ server, prisma, logger });

process.on('SIGTERM', () => {stopEmailWorker();stopChallengeScheduler();stopPictures();stopWebsites();shutdown('SIGTERM');});
process.on('SIGINT', () => {stopEmailWorker();stopChallengeScheduler();stopPictures();stopWebsites();shutdown('SIGINT');});
