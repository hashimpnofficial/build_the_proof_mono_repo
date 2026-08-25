import { pathToFileURL } from 'node:url';
import type { PlatformRole } from '@prisma/client';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/password.js';

export function assertSeedAllowed(nodeEnv: string | undefined): void {
  if (nodeEnv === 'production') {
    throw new Error('Refusing to run seed fixtures with NODE_ENV=production');
  }
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// The three launch categories, per migrations.md §5.1 and ticket 005 — real
// reference data, not a dev fixture. Nothing in the schema privileges these
// three; an admin adds a fourth without a migration.
export const SKILL_TAXONOMY: Array<{
  slug: string;
  name: string;
  colorToken: string;
  sortOrder: number;
  skills: string[];
}> = [
  {
    slug: 'marketing',
    name: 'Marketing',
    colorToken: 'purple',
    sortOrder: 0,
    skills: [
      'Campaign Strategy',
      'SEO',
      'Content Marketing',
      'Analytics',
      'Paid Media',
      'Copywriting',
      'Lifecycle Marketing',
    ],
  },
  {
    slug: 'programming',
    name: 'Programming',
    colorToken: 'blue',
    sortOrder: 1,
    skills: ['TypeScript', 'React', 'Next.js', 'Node.js', 'APIs', 'Testing', 'Data Structures', 'SQL'],
  },
  {
    slug: 'finance',
    name: 'Finance',
    colorToken: 'green',
    sortOrder: 2,
    skills: ['Financial Modeling', 'Valuation', 'Excel', 'Risk Analysis', 'Forecasting', 'Accounting'],
  },
];

// Idempotent (upsert on the natural key) — safe to re-run. Runs unconditionally,
// including in production, since this is real reference data other modules
// depend on from day one, not a dev-only fixture (unlike USER_FIXTURES below).
export async function seedSkillTaxonomy(): Promise<void> {
  for (const category of SKILL_TAXONOMY) {
    const savedCategory = await prisma.skillCategory.upsert({
      where: { slug: category.slug },
      update: { name: category.name, colorToken: category.colorToken, sortOrder: category.sortOrder },
      create: {
        slug: category.slug,
        name: category.name,
        colorToken: category.colorToken,
        sortOrder: category.sortOrder,
      },
    });

    for (const skillName of category.skills) {
      const skillSlug = slugify(skillName);
      await prisma.skill.upsert({
        where: { slug: skillSlug },
        update: { name: skillName, categoryId: savedCategory.id },
        create: { slug: skillSlug, name: skillName, categoryId: savedCategory.id },
      });
    }
  }
}

export const PROOF_TEMPLATES: Array<{
  slug: string;
  name: string;
  description: string;
  prompts: any;
  evidenceChecklist: string[];
  orderIndex: number;
}> = [
  {
    slug: 'project-write-up',
    name: 'Project Write-up',
    description: 'A delivered project with a measurable result',
    prompts: [
      { field: 'challenge', prompt: 'What was the core problem?', hint: 'Describe the context and the stakes.' },
      { field: 'contribution', prompt: 'What did you actually do?', hint: 'Use "I", not "we".' },
      { field: 'outcome', prompt: 'What changed as a result?', hint: 'A number is stronger than an adjective.' },
      { field: 'tools', prompt: 'What did you use?', hint: 'List the primary tools or frameworks.' }
    ],
    evidenceChecklist: ['Link to the live project', 'Before/after metrics', 'Architecture diagram'],
    orderIndex: 0,
  },
  {
    slug: 'case-study',
    name: 'Case Study',
    description: 'Analysis or strategy work',
    prompts: [
      { field: 'context', prompt: 'What was the situation?', hint: 'Who was the client or what was the market?' },
      { field: 'approach', prompt: 'How did you tackle it?', hint: 'Explain your methodology.' },
      { field: 'results', prompt: 'What were the findings?', hint: 'Highlight the actionable insights.' },
      { field: 'learnings', prompt: 'What did you learn?', hint: 'Reflect on the process.' }
    ],
    evidenceChecklist: ['Final presentation deck', 'Research summary', 'Client testimonial'],
    orderIndex: 1,
  },
  {
    slug: 'code-sample',
    name: 'Code Sample',
    description: 'A repository or technical artefact',
    prompts: [
      { field: 'problem', prompt: 'What does this code solve?', hint: 'Briefly explain the utility.' },
      { field: 'design-decisions', prompt: 'Why build it this way?', hint: 'Explain the architecture.' },
      { field: 'trade-offs', prompt: 'What compromises did you make?', hint: 'No code is perfect; own the trade-offs.' },
      { field: 'testing', prompt: 'How do you know it works?', hint: 'Mention the testing strategy.' }
    ],
    evidenceChecklist: ['GitHub repository link', 'Code snippet', 'Test coverage report'],
    orderIndex: 2,
  },
];

export async function seedProofTemplates(): Promise<void> {
  for (const template of PROOF_TEMPLATES) {
    await prisma.proofTemplate.upsert({
      where: { slug: template.slug },
      update: {
        name: template.name,
        description: template.description,
        prompts: template.prompts,
        evidenceChecklist: template.evidenceChecklist,
        orderIndex: template.orderIndex,
      },
      create: {
        slug: template.slug,
        name: template.name,
        description: template.description,
        prompts: template.prompts,
        evidenceChecklist: template.evidenceChecklist,
        orderIndex: template.orderIndex,
      },
    });
  }
}

function requireSeedPassword(): string {
  const password = process.env.SEED_PASSWORD;
  if (!password) {
    throw new Error('SEED_PASSWORD must be set in the environment to run the seed script');
  }
  return password;
}

// One per role, per migrations.md §5.3 — a status with no fixture is a status with no
// UI and no test. Proof/company/opportunity fixtures land once those modules exist.
const USER_FIXTURES: Array<{ email: string; displayName: string; role: PlatformRole }> = [
  { email: 'admin@buildtheproof.dev', displayName: 'Platform Admin', role: 'ADMIN' },
  { email: 'mentor1@buildtheproof.dev', displayName: 'Mentor One', role: 'MENTOR' },
  { email: 'mentor2@buildtheproof.dev', displayName: 'Mentor Two', role: 'MENTOR' },
  { email: 'builder1@buildtheproof.dev', displayName: 'Builder One', role: 'BUILDER' },
  { email: 'builder2@buildtheproof.dev', displayName: 'Builder Two', role: 'BUILDER' },
  { email: 'builder3@buildtheproof.dev', displayName: 'Builder Three', role: 'BUILDER' },
  { email: 'builder4@buildtheproof.dev', displayName: 'Builder Four', role: 'BUILDER' },
  { email: 'builder5@buildtheproof.dev', displayName: 'Builder Five', role: 'BUILDER' },
  { email: 'builder6@buildtheproof.dev', displayName: 'Builder Six', role: 'BUILDER' },
  { email: 'company1@buildtheproof.dev', displayName: 'Company User One', role: 'COMPANY_USER' },
  { email: 'company2@buildtheproof.dev', displayName: 'Company User Two', role: 'COMPANY_USER' },
  { email: 'company3@buildtheproof.dev', displayName: 'Company User Three', role: 'COMPANY_USER' },
];

async function main(): Promise<void> {
  await seedSkillTaxonomy();
  await seedProofTemplates();

  assertSeedAllowed(process.env.NODE_ENV);
  const passwordHash = await hashPassword(requireSeedPassword());

  for (const fixture of USER_FIXTURES) {
    await prisma.user.upsert({
      where: { email: fixture.email },
      update: {},
      create: {
        email: fixture.email,
        displayName: fixture.displayName,
        role: fixture.role,
        credential: { create: { passwordHash } },
      },
    });
  }
}

const isMainModule = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;

if (isMainModule) {
  main()
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (err: unknown) => {
      console.error(err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
