import { pathToFileURL } from 'node:url';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/password.js';
import { assertSeedAllowed, slugify } from './seed.js';

// Two extra categories beyond the three launch categories (migrations.md §5.1)
// — nothing in the schema privileges those three, an admin can add more
// without a migration (seed.ts's own comment). These cover the design/product
// sectors the demo builders below need.
const EXTRA_SKILL_TAXONOMY: Array<{
  slug: string;
  name: string;
  colorToken: string;
  sortOrder: number;
  skills: string[];
}> = [
  {
    slug: 'design',
    name: 'Design',
    colorToken: 'pink',
    sortOrder: 3,
    skills: ['UI Design', 'UX Research', 'Prototyping', 'Design Systems', 'Visual Design', 'Branding', 'Figma'],
  },
  {
    slug: 'product',
    name: 'Product',
    colorToken: 'orange',
    sortOrder: 4,
    skills: ['Product Strategy', 'Roadmapping', 'User Stories', 'A/B Testing', 'Stakeholder Management', 'Product Analytics'],
  },
];

async function seedExtraSkillTaxonomy(): Promise<void> {
  for (const category of EXTRA_SKILL_TAXONOMY) {
    const savedCategory = await prisma.skillCategory.upsert({
      where: { slug: category.slug },
      update: { name: category.name, colorToken: category.colorToken, sortOrder: category.sortOrder },
      create: { slug: category.slug, name: category.name, colorToken: category.colorToken, sortOrder: category.sortOrder },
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

// A stable Picsum (https://picsum.photos) seed per evidence image — Lorem
// Picsum is free-to-use placeholder photography, no attribution required.
// Each seed string always resolves to the same photo, so re-running this
// script produces identical evidence links (kept idempotent below).
function evidenceImageUrl(seed: string): string {
  return `https://picsum.photos/seed/${seed}/900/600`;
}

interface ProofTemplate {
  title: string;
  summary: string;
  description: string;
  roleTitle: string;
  tools: string[];
  evidence: { label: string; imageSeed: string }[];
}

interface SectorFixture {
  emailSlug: string;
  displayName: string;
  headline: string;
  bio: string;
  location: string;
  builderType: 'STUDENT' | 'EXPERIENCED';
  categorySlug: string;
  skillNames: string[];
  education?: { institution: string; degree: string; field: string };
  experience?: { company: string; role: string; startDate: string };
  proofs: ProofTemplate[];
}

const SECTORS: SectorFixture[] = [
  {
    emailSlug: 'software-engineer',
    displayName: 'Priya Sharma',
    headline: 'Software Engineer',
    bio: 'Full-stack engineer who ships product features end to end.',
    location: 'Bengaluru, India',
    builderType: 'EXPERIENCED',
    categorySlug: 'programming',
    skillNames: ['TypeScript', 'React', 'Node.js'],
    experience: { company: 'Northwind Labs', role: 'Software Engineer', startDate: '2022-03-01' },
    proofs: [
      {
        title: 'Real-time order tracking dashboard',
        summary: 'Built a live order-tracking dashboard used by 3,000+ daily active operators.',
        description: 'Designed and built a real-time dashboard on top of a WebSocket feed, replacing a manual spreadsheet workflow. Cut average order-status lookup time from 4 minutes to under 10 seconds.',
        roleTitle: 'Lead engineer',
        tools: ['TypeScript', 'React', 'Node.js', 'WebSockets'],
        evidence: [{ label: 'Dashboard UI screenshot', imageSeed: 'swe-priya-dashboard' }, { label: 'Architecture diagram', imageSeed: 'swe-priya-arch' }],
      },
      {
        title: 'Checkout API latency reduction',
        summary: 'Reduced checkout API p95 latency by 62% through query batching and caching.',
        description: 'Profiled the checkout service, identified N+1 queries and redundant external calls, and introduced a request-scoped cache. p95 latency dropped from 850ms to 320ms with no correctness regressions.',
        roleTitle: 'Backend engineer',
        tools: ['Node.js', 'PostgreSQL', 'Redis'],
        evidence: [{ label: 'Latency graph before/after', imageSeed: 'swe-priya-latency' }],
      },
    ],
  },
  {
    emailSlug: 'backend-developer',
    displayName: 'Daniel Osei',
    headline: 'Backend Developer',
    bio: 'Backend developer focused on reliable, well-tested APIs.',
    location: 'Accra, Ghana',
    builderType: 'EXPERIENCED',
    categorySlug: 'programming',
    skillNames: ['Node.js', 'SQL', 'APIs'],
    experience: { company: 'Fenwick Systems', role: 'Backend Developer', startDate: '2021-06-15' },
    proofs: [
      {
        title: 'Multi-tenant billing service',
        summary: 'Designed a multi-tenant billing API handling 12,000 invoices per month.',
        description: 'Built a billing microservice from scratch with idempotent payment webhooks, retry-safe invoice generation, and a full audit trail. Zero double-charge incidents since launch.',
        roleTitle: 'Backend developer',
        tools: ['Node.js', 'PostgreSQL', 'Stripe API'],
        evidence: [{ label: 'API schema diagram', imageSeed: 'be-daniel-schema' }, { label: 'Billing dashboard', imageSeed: 'be-daniel-dashboard' }],
      },
      {
        title: 'Database migration with zero downtime',
        summary: 'Migrated a 40M-row production table with zero downtime.',
        description: 'Planned and executed a live schema migration using a dual-write/backfill/cutover strategy, keeping the service fully available throughout.',
        roleTitle: 'Backend developer',
        tools: ['PostgreSQL', 'SQL'],
        evidence: [{ label: 'Migration runbook screenshot', imageSeed: 'be-daniel-migration' }],
      },
    ],
  },
  {
    emailSlug: 'mobile-developer',
    displayName: 'Wei Zhang',
    headline: 'Mobile Developer',
    bio: 'Computer science student building React Native apps on the side.',
    location: 'Singapore',
    builderType: 'STUDENT',
    categorySlug: 'programming',
    skillNames: ['React', 'TypeScript', 'Testing'],
    education: { institution: 'National University of Singapore', degree: 'B.Comp Computer Science', field: 'Computer Science' },
    proofs: [
      {
        title: 'Campus events app',
        summary: 'Shipped a React Native app used by 1,800 students to discover campus events.',
        description: 'Built and published a cross-platform events app with offline caching and push notifications, working solo from design to App Store release.',
        roleTitle: 'Mobile developer',
        tools: ['React Native', 'TypeScript', 'Expo'],
        evidence: [{ label: 'App screenshot — home feed', imageSeed: 'mobile-wei-home' }, { label: 'App screenshot — event detail', imageSeed: 'mobile-wei-detail' }],
      },
      {
        title: 'Offline-first note sync module',
        summary: 'Built an offline-first sync engine with conflict resolution for a notes app.',
        description: 'Implemented a local-first storage layer with a last-write-wins merge strategy and background sync, covered by unit and integration tests.',
        roleTitle: 'Mobile developer',
        tools: ['React Native', 'SQLite', 'Testing'],
        evidence: [{ label: 'Sync flow diagram', imageSeed: 'mobile-wei-sync' }],
      },
    ],
  },
  {
    emailSlug: 'devops-engineer',
    displayName: 'Lucas Ferreira',
    headline: 'DevOps Engineer',
    bio: 'DevOps engineer obsessed with reliable, boring deploys.',
    location: 'Lisbon, Portugal',
    builderType: 'EXPERIENCED',
    categorySlug: 'programming',
    skillNames: ['APIs', 'Testing', 'Data Structures'],
    experience: { company: 'Solvane Cloud', role: 'DevOps Engineer', startDate: '2020-09-01' },
    proofs: [
      {
        title: 'CI/CD pipeline rebuild',
        summary: 'Rebuilt CI/CD pipelines, cutting average deploy time from 38 to 6 minutes.',
        description: 'Replaced a monolithic Jenkins pipeline with parallelized, cached GitHub Actions workflows, and added automated rollback on failed health checks.',
        roleTitle: 'DevOps engineer',
        tools: ['GitHub Actions', 'Docker', 'Terraform'],
        evidence: [{ label: 'Pipeline dashboard', imageSeed: 'devops-lucas-pipeline' }, { label: 'Deploy time graph', imageSeed: 'devops-lucas-graph' }],
      },
      {
        title: 'Production incident response overhaul',
        summary: 'Cut mean-time-to-recovery for production incidents by 70%.',
        description: 'Introduced structured on-call runbooks, automated alerting with clear ownership, and a blameless postmortem process adopted across three teams.',
        roleTitle: 'DevOps engineer',
        tools: ['Prometheus', 'Grafana', 'PagerDuty'],
        evidence: [{ label: 'Monitoring dashboard', imageSeed: 'devops-lucas-monitor' }],
      },
    ],
  },
  {
    emailSlug: 'ui-ux-designer',
    displayName: 'Sofia Martins',
    headline: 'UI/UX Designer',
    bio: 'Product designer who bridges research and pixel-perfect UI.',
    location: 'Sao Paulo, Brazil',
    builderType: 'EXPERIENCED',
    categorySlug: 'design',
    skillNames: ['UI Design', 'UX Research', 'Figma'],
    experience: { company: 'Bloomtide', role: 'Product Designer', startDate: '2021-02-01' },
    proofs: [
      {
        title: 'Onboarding redesign',
        summary: 'Redesigned onboarding, lifting activation rate from 41% to 68%.',
        description: 'Ran 12 user interviews, mapped the drop-off funnel, and redesigned the first-run flow around a single clear action per screen. Validated with an A/B test before full rollout.',
        roleTitle: 'Product designer',
        tools: ['Figma', 'Maze', 'FigJam'],
        evidence: [{ label: 'Before/after onboarding flow', imageSeed: 'uiux-sofia-onboarding' }, { label: 'User research synthesis board', imageSeed: 'uiux-sofia-research' }],
      },
      {
        title: 'Design system foundations',
        summary: 'Built a design system adopted across 4 product squads.',
        description: 'Audited inconsistent UI patterns across the product, then defined a token-based design system with documented components, cutting new-screen design time by half.',
        roleTitle: 'Product designer',
        tools: ['Figma', 'Design Systems'],
        evidence: [{ label: 'Design system component library', imageSeed: 'uiux-sofia-system' }],
      },
    ],
  },
  {
    emailSlug: 'graphic-designer',
    displayName: 'Amara Okafor',
    headline: 'Graphic Designer',
    bio: 'Design student building a brand and visual design portfolio.',
    location: 'Lagos, Nigeria',
    builderType: 'STUDENT',
    categorySlug: 'design',
    skillNames: ['Visual Design', 'Branding', 'Figma'],
    education: { institution: 'University of Lagos', degree: 'BA Visual Arts', field: 'Graphic Design' },
    proofs: [
      {
        title: 'Café brand identity',
        summary: 'Designed a full brand identity for a local café chain, from logo to packaging.',
        description: 'Delivered a complete identity system — logo, color palette, packaging, and signage — for a 3-location café chain, presented to and approved by the owners.',
        roleTitle: 'Freelance designer',
        tools: ['Figma', 'Illustrator'],
        evidence: [{ label: 'Logo and brand board', imageSeed: 'graphic-amara-brand' }, { label: 'Packaging mockup', imageSeed: 'graphic-amara-packaging' }],
      },
      {
        title: 'Campus event poster series',
        summary: 'Designed a 6-piece poster series for a university arts festival.',
        description: 'Created a cohesive visual language across six event posters and social assets, increasing event page click-through by an estimated 30% versus the prior year.',
        roleTitle: 'Freelance designer',
        tools: ['Illustrator', 'Photoshop'],
        evidence: [{ label: 'Poster series', imageSeed: 'graphic-amara-poster' }],
      },
    ],
  },
  {
    emailSlug: 'product-manager',
    displayName: 'James Whitfield',
    headline: 'Product Manager',
    bio: 'Product manager focused on measurable outcomes over output.',
    location: 'London, UK',
    builderType: 'EXPERIENCED',
    categorySlug: 'product',
    skillNames: ['Product Strategy', 'Roadmapping', 'Stakeholder Management'],
    experience: { company: 'Larkspur', role: 'Product Manager', startDate: '2020-11-01' },
    proofs: [
      {
        title: 'Self-serve upgrade flow launch',
        summary: 'Launched a self-serve upgrade flow, growing paid conversion by 24%.',
        description: 'Led discovery, defined the roadmap, and shipped a self-serve upgrade flow that removed sales-assisted friction for the smallest customer segment, validated with a phased rollout.',
        roleTitle: 'Product manager',
        tools: ['Amplitude', 'Linear', 'Figma'],
        evidence: [{ label: 'Funnel analytics', imageSeed: 'pm-james-funnel' }, { label: 'Roadmap snapshot', imageSeed: 'pm-james-roadmap' }],
      },
      {
        title: 'Cross-team prioritization framework',
        summary: 'Introduced a scoring framework that cut roadmap debate cycles in half.',
        description: 'Designed and rolled out a lightweight RICE-based prioritization framework across three product squads, reducing planning meeting time from 4 hours to under 2 per quarter.',
        roleTitle: 'Product manager',
        tools: ['Notion', 'Linear'],
        evidence: [{ label: 'Prioritization framework doc', imageSeed: 'pm-james-framework' }],
      },
    ],
  },
  {
    emailSlug: 'data-analyst',
    displayName: 'Meera Iyer',
    headline: 'Data Analyst',
    bio: 'Statistics student turning messy data into decisions.',
    location: 'Mumbai, India',
    builderType: 'STUDENT',
    categorySlug: 'programming',
    skillNames: ['SQL', 'Data Structures', 'Testing'],
    education: { institution: 'University of Mumbai', degree: 'BSc Statistics', field: 'Statistics' },
    proofs: [
      {
        title: 'Churn prediction analysis',
        summary: 'Built a churn analysis that identified the top 3 predictive drop-off signals.',
        description: 'Analyzed 18 months of product usage data in SQL and Python, surfacing three behavioral signals that predicted churn 30 days out with 78% precision.',
        roleTitle: 'Data analyst (intern)',
        tools: ['SQL', 'Python', 'Pandas'],
        evidence: [{ label: 'Churn cohort chart', imageSeed: 'data-meera-churn' }, { label: 'SQL query and results', imageSeed: 'data-meera-sql' }],
      },
      {
        title: 'Marketing spend efficiency dashboard',
        summary: 'Built a dashboard that reallocated 15% of ad spend toward higher-ROI channels.',
        description: 'Built a self-serve dashboard blending ad spend and conversion data across four channels, directly informing a budget reallocation the following quarter.',
        roleTitle: 'Data analyst (intern)',
        tools: ['SQL', 'Looker Studio'],
        evidence: [{ label: 'Spend efficiency dashboard', imageSeed: 'data-meera-dashboard' }],
      },
    ],
  },
  {
    emailSlug: 'digital-marketer',
    displayName: 'Chloe Bennett',
    headline: 'Digital Marketer',
    bio: 'Growth marketer specializing in lifecycle and content.',
    location: 'Austin, USA',
    builderType: 'EXPERIENCED',
    categorySlug: 'marketing',
    skillNames: ['SEO', 'Content Marketing', 'Analytics'],
    experience: { company: 'Meridian Growth', role: 'Digital Marketing Lead', startDate: '2021-08-01' },
    proofs: [
      {
        title: 'Organic traffic growth campaign',
        summary: 'Grew organic search traffic 3.2x in nine months through a content overhaul.',
        description: 'Rebuilt the content strategy around search intent clusters, restructured internal linking, and shipped 40 rewritten pages, tripling organic sessions.',
        roleTitle: 'Digital marketing lead',
        tools: ['Ahrefs', 'Google Search Console', 'Content Marketing'],
        evidence: [{ label: 'Organic traffic growth chart', imageSeed: 'marketing-chloe-traffic' }, { label: 'Keyword ranking report', imageSeed: 'marketing-chloe-keywords' }],
      },
      {
        title: 'Lifecycle email re-engagement flow',
        summary: 'Built a lifecycle email flow that recovered 18% of dormant accounts.',
        description: 'Designed a 5-email re-engagement sequence with behavior-based branching, recovering nearly a fifth of accounts inactive for 60+ days.',
        roleTitle: 'Digital marketing lead',
        tools: ['Klaviyo', 'Analytics'],
        evidence: [{ label: 'Email flow performance', imageSeed: 'marketing-chloe-email' }],
      },
    ],
  },
  {
    emailSlug: 'financial-analyst',
    displayName: 'Omar Haddad',
    headline: 'Financial Analyst',
    bio: 'Financial analyst focused on forecasting and unit economics.',
    location: 'Dubai, UAE',
    builderType: 'EXPERIENCED',
    categorySlug: 'finance',
    skillNames: ['Financial Modeling', 'Excel', 'Forecasting'],
    experience: { company: 'Falcon Partners', role: 'Financial Analyst', startDate: '2020-04-01' },
    proofs: [
      {
        title: 'Three-statement forecasting model',
        summary: 'Built a three-statement model that became the company\'s board reporting standard.',
        description: 'Built a fully linked three-statement financial model with scenario toggles, replacing a fragile spreadsheet that broke every quarter close.',
        roleTitle: 'Financial analyst',
        tools: ['Excel', 'Financial Modeling'],
        evidence: [{ label: 'Financial model screenshot', imageSeed: 'finance-omar-model' }, { label: 'Scenario comparison chart', imageSeed: 'finance-omar-scenario' }],
      },
      {
        title: 'Unit economics deep dive',
        summary: 'Unit economics analysis that reversed a planned price cut.',
        description: 'Built a cohort-based unit economics model showing that a proposed price cut would worsen contribution margin, leading leadership to reverse the decision.',
        roleTitle: 'Financial analyst',
        tools: ['Excel', 'Risk Analysis'],
        evidence: [{ label: 'Unit economics breakdown', imageSeed: 'finance-omar-economics' }],
      },
    ],
  },
];

async function main(): Promise<void> {
  assertSeedAllowed(process.env.NODE_ENV);
  const password = process.env.SEED_PASSWORD;
  if (!password) {
    throw new Error('SEED_PASSWORD must be set in the environment to run this script');
  }
  const passwordHash = await hashPassword(password);

  await seedExtraSkillTaxonomy();

  const categories = await prisma.skillCategory.findMany();
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));
  const skills = await prisma.skill.findMany();
  const skillByName = new Map(skills.map((s) => [s.name, s]));

  for (const sector of SECTORS) {
    const email = `demo-${sector.emailSlug}@buildtheproof.dev`;
    const category = categoryBySlug.get(sector.categorySlug);
    if (!category) throw new Error(`Unknown category slug: ${sector.categorySlug}`);

    const user = await prisma.user.upsert({
      where: { email },
      update: { displayName: sector.displayName },
      create: {
        email,
        displayName: sector.displayName,
        role: 'BUILDER',
        onboardingCompletedAt: new Date(),
        credential: { create: { passwordHash } },
      },
    });

    const username = slugify(sector.displayName) + '-' + sector.emailSlug;
    const skillIds = sector.skillNames.map((name) => {
      const skill = skillByName.get(name);
      if (!skill) throw new Error(`Unknown skill name: ${name}`);
      return skill.id;
    });

    const profile = await prisma.builderProfile.upsert({
      where: { userId: user.id },
      update: {
        headline: sector.headline,
        bio: sector.bio,
        location: sector.location,
        builderType: sector.builderType,
        primarySkillCategoryId: category.id,
      },
      create: {
        userId: user.id,
        username,
        headline: sector.headline,
        bio: sector.bio,
        location: sector.location,
        builderType: sector.builderType,
        primarySkillCategoryId: category.id,
        visibility: 'PUBLIC',
      },
    });

    await prisma.builderSkill.deleteMany({ where: { profileId: profile.id } });
    await prisma.builderSkill.createMany({
      data: skillIds.map((skillId) => ({ profileId: profile.id, skillId })),
    });

    if (sector.education) {
      const existing = await prisma.educationEntry.findFirst({ where: { profileId: profile.id } });
      if (!existing) {
        await prisma.educationEntry.create({
          data: { profileId: profile.id, institution: sector.education.institution, degree: sector.education.degree, field: sector.education.field },
        });
      }
    }
    if (sector.experience) {
      const existing = await prisma.experienceEntry.findFirst({ where: { profileId: profile.id } });
      if (!existing) {
        await prisma.experienceEntry.create({
          data: {
            profileId: profile.id,
            company: sector.experience.company,
            role: sector.experience.role,
            startDate: new Date(sector.experience.startDate),
            isCurrent: true,
          },
        });
      }
    }

    for (let i = 0; i < sector.proofs.length; i++) {
      const proofTemplate = sector.proofs[i]!;
      const slug = `${sector.emailSlug}-${slugify(proofTemplate.title)}`;
      const verifiedAt = new Date(Date.now() - (i + 1) * 5 * 24 * 60 * 60 * 1000);

      const existingProof = await prisma.proof.findUnique({ where: { slug } });
      const proof = existingProof
        ? await prisma.proof.update({
            where: { slug },
            data: {
              title: proofTemplate.title,
              summary: proofTemplate.summary,
              description: proofTemplate.description,
              roleTitle: proofTemplate.roleTitle,
              tools: proofTemplate.tools,
              status: 'VERIFIED',
              verifiedAt,
            },
          })
        : await prisma.proof.create({
            data: {
              ownerId: user.id,
              slug,
              title: proofTemplate.title,
              summary: proofTemplate.summary,
              description: proofTemplate.description,
              roleTitle: proofTemplate.roleTitle,
              tools: proofTemplate.tools,
              skillCategoryId: category.id,
              status: 'VERIFIED',
              verifiedAt,
              submittedAt: verifiedAt,
            },
          });

      await prisma.proofSkill.deleteMany({ where: { proofId: proof.id } });
      await prisma.proofSkill.createMany({
        data: skillIds.map((skillId) => ({ proofId: proof.id, skillId })),
      });

      await prisma.proofFile.deleteMany({ where: { proofId: proof.id } });
      await prisma.proofFile.createMany({
        data: proofTemplate.evidence.map((item, index) => ({
          proofId: proof.id,
          kind: 'LINK' as const,
          url: evidenceImageUrl(item.imageSeed),
          label: item.label,
          sortOrder: index,
        })),
      });

      await prisma.proofMetric.upsert({
        where: { proofId: proof.id },
        update: {},
        create: { proofId: proof.id, views: 40 + Math.floor(Math.random() * 460), bookmarks: Math.floor(Math.random() * 20) },
      });
    }
  }

  console.log(`Seeded ${SECTORS.length} demo builders with ${SECTORS.reduce((sum, s) => sum + s.proofs.length, 0)} proofs.`);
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
