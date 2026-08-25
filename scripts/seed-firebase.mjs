import { readFileSync, existsSync } from "node:fs";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const env = loadEnv();
const useEmulator = env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === "1" || Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || (useEmulator ? "demo-build-the-proof" : undefined);

if (!projectId) {
  throw new Error("Missing NEXT_PUBLIC_FIREBASE_PROJECT_ID. Copy .env.example to .env.local first.");
}

// Seeding needs to create/overwrite documents across every collection
// regardless of who owns them (a mentor's programs, a student's proofs, an
// admin-only certificates write, ...). firestore.rules intentionally has no
// bootstrap escape hatch for that — the standard fix is a privileged,
// server-side SDK that bypasses security rules entirely, rather than trying
// to sign in as a different demo user before every single write.
if (useEmulator) {
  // The admin SDK talks to the emulator automatically via the
  // FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST env vars that
  // `firebase emulators:exec` sets for this process — no credentials needed.
  initializeApp({ projectId });
} else {
  try {
    initializeApp({ credential: applicationDefault(), projectId });
  } catch {
    throw new Error(
      "Seeding a real Firebase project requires Application Default Credentials. Run `gcloud auth application-default login`, " +
      "or set GOOGLE_APPLICATION_CREDENTIALS to a service account JSON, then re-run this script.",
    );
  }
}

const auth = getAuth();
const db = getFirestore();

const password = "BuildProof123!";
const demoAccounts = {
  student: "student@buildtheproof.demo",
  mentor: "mentor@buildtheproof.demo",
  admin: "admin@buildtheproof.demo",
  partner: "partner@buildtheproof.demo",
  company: "company@buildtheproof.demo",
};

const categories = [
  { slug: "marketing", name: "Marketing", description: "Turn research, campaigns, and measurable growth into credible proof of skill.", skills: ["Campaign Strategy", "SEO", "Analytics", "Copywriting"], proofCount: 2, programCount: 2, color: "violet" },
  { slug: "programming", name: "Programming", description: "Publish working products, repositories, and engineering decisions that employers can inspect.", skills: ["TypeScript", "React", "Next.js", "Testing"], proofCount: 1, programCount: 1, color: "blue" },
  { slug: "finance", name: "Finance", description: "Demonstrate analysis through models, forecasts, valuations, and decision-ready reports.", skills: ["Financial Modeling", "Valuation", "Excel", "Risk Analysis"], proofCount: 1, programCount: 1, color: "emerald" },
];

const publicBuilders = [
  { id: "u-arjun", username: "arjun-mehta", name: "Arjun Mehta", initials: "AM", role: "user", headline: "Frontend engineer focused on accessible product experiences", bio: "I ship tested, accessible web products and write about implementation tradeoffs.", location: "Pune, India", categories: ["programming"], skills: ["TypeScript", "React", "Next.js", "Testing"], proofCount: 1, certificateCount: 1 },
  { id: "u-nisha", username: "nisha-iyer", name: "Nisha Iyer", initials: "NI", role: "user", headline: "Finance graduate building decision-ready models", bio: "I translate operating assumptions into transparent financial models.", location: "Mumbai, India", categories: ["finance"], skills: ["Financial Modeling", "Valuation", "Excel"], proofCount: 1, certificateCount: 1 },
];

// Referenced by programs (e.g. as a mentorId) but doesn't need to sign in, so
// it's seeded like the public builders above rather than through ensureAccount.
const otherProfiles = [
  { id: "u-vikram", username: "vikram-rao", name: "Vikram Rao", initials: "VR", role: "mentor", headline: "Lead instructor, Production React Portfolio Lab", bio: "Vikram leads CodeCraft Institute's engineering cohorts and reviews every capstone submission.", location: "Bengaluru, India", categories: ["programming"], skills: ["React", "TypeScript", "Testing"], proofCount: 0, certificateCount: 0 },
];

const accountUids = {};
for (const [key, email] of Object.entries(demoAccounts)) {
  accountUids[key] = await ensureAccount(email, password);
}

const student = {
  username: "aisha-khan",
  name: "Aisha Khan",
  initials: "AK",
  role: "user",
  headline: "Growth marketer turning experiments into repeatable systems",
  bio: "I build evidence-led growth programs for consumer brands and document the decisions behind every result.",
  location: "Bengaluru, India",
  categories: ["marketing"],
  skills: ["Campaign Strategy", "Paid Media", "Analytics", "Copywriting"],
  proofCount: 2,
  certificateCount: 1,
  availability: "Open to growth roles",
  email: demoAccounts.student,
  phone: "+91 98765 43210",
  website: "https://aishakhan.example.com",
  education: [{ school: "St. Joseph's College of Commerce", degree: "B.Com Marketing and Business Analytics", period: "2021-2024", detail: "Graduated with distinction" }],
  experience: [{ company: "Northstar Consumer Labs", role: "Growth Marketing Associate", period: "2024-Present", detail: "Runs acquisition experiments across paid and lifecycle channels." }],
  socialLinks: [{ label: "LinkedIn", url: "https://linkedin.com/in/aisha-khan" }, { label: "Portfolio", url: "https://aishakhan.example.com" }],
  updatedAt: new Date().toISOString(),
};

const mentor = {
  username: "priya-menon",
  name: "Priya Menon",
  initials: "PM",
  role: "mentor",
  headline: "Marketing mentor helping builders turn campaigns into proof",
  bio: "I mentor growth and SEO programs with structured review and practical feedback.",
  location: "Bengaluru, India",
  categories: ["marketing"],
  skills: ["Campaign Strategy", "SEO", "Analytics"],
  proofCount: 0,
  certificateCount: 0,
  email: demoAccounts.mentor,
  updatedAt: new Date().toISOString(),
};

const adminProfile = {
  username: "admin-operator",
  name: "Admin Operator",
  initials: "AO",
  role: "admin",
  headline: "Platform operations",
  bio: "Approves programs and keeps proof operations moving.",
  location: "Remote",
  categories: ["marketing", "programming", "finance"],
  skills: ["Operations", "Reviews", "Programs"],
  proofCount: 0,
  certificateCount: 0,
  email: demoAccounts.admin,
  updatedAt: new Date().toISOString(),
};

const partner = {
  username: "codecraft-institute",
  name: "CodeCraft Institute",
  initials: "CC",
  role: "partner",
  headline: "Partner institution delivering proof-led engineering programs",
  bio: "CodeCraft Institute runs cohort-based engineering programs and issues mentor-verified proof for graduates.",
  location: "Bengaluru, India",
  categories: ["programming"],
  skills: ["Curriculum Design", "Cohort Delivery", "Career Outcomes"],
  proofCount: 0,
  certificateCount: 0,
  email: demoAccounts.partner,
  updatedAt: new Date().toISOString(),
};

const company = {
  username: "orbit-commerce",
  name: "Orbit Commerce",
  initials: "OC",
  role: "company",
  headline: "Hiring partner sourcing proof-backed talent",
  bio: "Orbit Commerce hires through published proof instead of self-reported resumes.",
  location: "Remote",
  categories: ["marketing", "programming", "finance"],
  skills: ["Talent Sourcing", "Technical Screening"],
  proofCount: 0,
  certificateCount: 0,
  email: demoAccounts.company,
  updatedAt: new Date().toISOString(),
};

await Promise.all([
  db.collection("profiles").doc(accountUids.student).set(student),
  db.collection("profiles").doc(accountUids.mentor).set(mentor),
  db.collection("profiles").doc(accountUids.admin).set(adminProfile),
  db.collection("profiles").doc(accountUids.partner).set(partner),
  db.collection("profiles").doc(accountUids.company).set(company),
  ...publicBuilders.map((builder) => db.collection("profiles").doc(builder.id).set(builder)),
  ...otherProfiles.map((profile) => db.collection("profiles").doc(profile.id).set(profile)),
  ...categories.map((category) => db.collection("categories").doc(category.slug).set(category)),
]);

const programs = [
  {
    id: "p-performance-marketing",
    title: "Performance Marketing Proof Sprint",
    slug: "performance-marketing-proof-sprint",
    description: "Plan, launch, and explain a channel experiment with a measurable acquisition outcome.",
    category: "marketing",
    provider: "Priya Menon",
    providerType: "Mentor",
    mentorId: accountUids.mentor,
    mentorName: "Priya Menon",
    mentor: "Priya Menon",
    deliveryMode: "Online",
    price: 8999,
    duration: "5 weeks",
    level: "Intermediate",
    status: "Published",
    enrollments: 1,
    completion: 68,
    rating: 4.8,
    maxStudents: 60,
    workshops: ["From business goal to testable hypothesis", "Creative and channel design", "Measurement that survives scrutiny", "Capstone review"],
    skills: ["Campaign Strategy", "Paid Media", "Analytics"],
    nextCohort: "5 Aug 2026",
    approvedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "p-react-lab",
    title: "Production React Portfolio Lab",
    slug: "production-react-portfolio-lab",
    description: "Build an accessible, tested product and publish the engineering proof behind it.",
    category: "programming",
    provider: "CodeCraft Institute",
    providerType: "Partner Institution",
    mentorId: "u-vikram",
    mentorName: "Vikram Rao",
    mentor: "Vikram Rao",
    deliveryMode: "Offline",
    location: "Indiranagar, Bengaluru",
    price: 14900,
    duration: "6 weeks",
    level: "Intermediate",
    status: "Published",
    enrollments: 24,
    completion: 78,
    rating: 4.9,
    maxStudents: 30,
    workshops: ["Product framing and architecture", "Accessible interface systems", "Data and state", "Testing and release", "Capstone demo"],
    skills: ["React", "TypeScript", "Testing"],
    nextCohort: "12 Aug 2026",
    approvedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "p-api-product-engineering",
    title: "API Product Engineering",
    slug: "api-product-engineering",
    description: "Design and document a resilient API-backed product with meaningful tests.",
    category: "programming",
    provider: "Priya Menon",
    providerType: "Mentor",
    mentorId: accountUids.mentor,
    mentorName: "Priya Menon",
    mentor: "Priya Menon",
    deliveryMode: "Online",
    price: 10900,
    duration: "6 weeks",
    level: "Advanced",
    status: "Pending Approval",
    enrollments: 0,
    completion: 0,
    rating: 0,
    maxStudents: 35,
    workshops: ["Domain modeling", "API contracts", "Failure design", "Release proof"],
    skills: ["APIs", "TypeScript", "Testing"],
    nextCohort: "TBA",
    updatedAt: new Date().toISOString(),
  },
];

for (const program of programs) {
  await db.collection("programs").doc(program.id).set(program);
}

const batches = [
  { id: "b-marketing-aug", programId: "p-performance-marketing", name: "August evening batch", startDate: "5 Aug 2026", endDate: "9 Sep 2026", schedule: "Tue/Thu 6:30 PM", capacity: 30, enrolledCount: 1, status: "Open", programStatus: "Published", mentorId: accountUids.mentor },
  { id: "b-marketing-weekend", programId: "p-performance-marketing", name: "Weekend builder batch", startDate: "8 Aug 2026", endDate: "12 Sep 2026", schedule: "Sat 10:00 AM", capacity: 30, enrolledCount: 0, status: "Open", programStatus: "Published", mentorId: accountUids.mentor },
  { id: "b-react-aug", programId: "p-react-lab", name: "Bengaluru August batch", startDate: "12 Aug 2026", endDate: "23 Sep 2026", schedule: "Mon/Wed 7:00 PM", capacity: 30, enrolledCount: 24, status: "Open", programStatus: "Published", mentorId: "u-vikram" },
  { id: "b-api-sept", programId: "p-api-product-engineering", name: "September online batch", startDate: "2 Sep 2026", endDate: "14 Oct 2026", schedule: "Wed/Fri 6:00 PM", capacity: 35, enrolledCount: 0, status: "Open", programStatus: "Pending Approval", mentorId: accountUids.mentor },
];

for (const batch of batches) {
  await db.collection("programs").doc(batch.programId).collection("batches").doc(batch.id).set(batch);
}

const enrollment = {
  id: "e-aisha-marketing",
  studentId: accountUids.student,
  programId: "p-performance-marketing",
  batchId: "b-marketing-aug",
  mentorId: accountUids.mentor,
  status: "In progress",
  progressPercent: 68,
  joinedAt: "2026-07-01",
};

await db.collection("enrollments").doc(enrollment.id).set(enrollment);
await db.collection("progress").doc(enrollment.id).set({
  id: enrollment.id,
  enrollmentId: enrollment.id,
  studentId: accountUids.student,
  programId: enrollment.programId,
  batchId: enrollment.batchId,
  mentorId: accountUids.mentor,
  workshopProgress: 75,
  assignmentProgress: 61,
  mentorNotes: "Strong experiment framing. Needs final result evidence before proof submission.",
  updatedAt: new Date().toISOString(),
});

const proofs = [
  { id: "pr-aisha-d2c", slug: "d2c-launch-campaign-lower-cac", ownerId: accountUids.student, owner: "Aisha Khan", ownerInitials: "AK", title: "D2C Launch Campaign: 38% Lower CAC", description: "A complete acquisition experiment showing the audience hypothesis, creative iterations, spend decisions, and lift across a six-week launch.", category: "marketing", skills: ["Campaign Strategy", "Paid Media", "Analytics"], sourceFlow: "showcase", status: "Published", badge: "Verified", score: 91, publishedAt: "2 Jul 2026", submittedAt: "2 Jul 2026", views: 1842, likes: 126, comments: 18, cover: "violet", role: "Growth Marketing Lead", timeline: "May-Jun 2026 - 6 weeks", tools: ["Meta Ads", "GA4", "Looker Studio", "Figma"], contribution: "Owned the audience research, experiment design, channel setup, and weekly performance readout.", outcome: "Reduced blended CAC by 38% while increasing qualified trial starts by 24%.", challenge: "The team needed a repeatable acquisition motion without increasing the monthly media budget.", links: ["https://aishakhan.example.com/d2c-campaign"], files: [{ name: "campaign-case-study.pdf", type: "PDF", size: "6.4 MB" }] },
  { id: "pr-aisha-retention", slug: "retention-email-experiment", ownerId: accountUids.student, owner: "Aisha Khan", ownerInitials: "AK", title: "Retention Email Experiment", description: "A lifecycle email test with segment logic, message variants, and a transparent readout of retention impact.", category: "marketing", skills: ["Lifecycle Marketing", "Analytics", "Copywriting"], sourceFlow: "training", programId: "p-performance-marketing", program: "Performance Marketing Proof Sprint", enrollmentId: enrollment.id, batchId: enrollment.batchId, provider: "Priya Menon", deliveryMode: "Online", status: "Draft", badge: "Pending Verification", submittedAt: "10 Jul 2026", views: 0, likes: 0, comments: 0, cover: "rose", files: [] },
  { id: "pr-arjun-react", slug: "accessible-expense-tracker-nextjs", ownerId: "u-arjun", owner: "Arjun Mehta", ownerInitials: "AM", title: "Accessible Expense Tracker in Next.js", description: "A keyboard-first personal finance product with tested calculations and an engineering decision log.", category: "programming", skills: ["Next.js", "TypeScript", "Testing"], sourceFlow: "training", programId: "p-react-lab", program: "Production React Portfolio Lab", provider: "CodeCraft Institute", deliveryMode: "Offline", status: "Published", badge: "Mentor Verified", score: 88, publishedAt: "28 Jun 2026", submittedAt: "26 Jun 2026", views: 2317, likes: 204, comments: 27, cover: "blue", files: [{ name: "engineering-notes.pdf", type: "PDF", size: "3.2 MB" }] },
];

for (const proof of proofs) {
  await db.collection("proofs").doc(proof.id).set({ ...proof, updatedAt: FieldValue.serverTimestamp() });
}

await db.collection("certificates").doc("BTP-2026-MKT-1042").set({
  holder: "Aisha Khan",
  holderId: accountUids.student,
  proofId: "pr-aisha-d2c",
  proof: "D2C Launch Campaign: 38% Lower CAC",
  badge: "Verified",
  status: "Valid",
  issuedAt: "2 Jul 2026",
  issuer: "Build The Proof",
});

await db.collection("notifications").doc("n-aisha-progress").set({
  title: "Program progress updated",
  body: "Priya updated your final proof readiness notes.",
  time: "Today",
  type: "program",
  read: false,
  href: "/user/programs/e-aisha-marketing",
  recipientId: accountUids.student,
});

console.log("Seeded Firebase demo data.");
console.log(`Student: ${demoAccounts.student} / ${password}`);
console.log(`Mentor: ${demoAccounts.mentor} / ${password}`);
console.log(`Admin: ${demoAccounts.admin} / ${password}`);
console.log(`Partner: ${demoAccounts.partner} / ${password}`);
console.log(`Company: ${demoAccounts.company} / ${password}`);

async function ensureAccount(email, accountPassword) {
  try {
    const user = await auth.getUserByEmail(email);
    return user.uid;
  } catch (error) {
    if (error?.code !== "auth/user-not-found") throw error;
    const user = await auth.createUser({ email, password: accountPassword, emailVerified: true });
    return user.uid;
  }
}

function loadEnv() {
  const result = {};
  // Earlier files take precedence: .env.local overrides .env. Real secrets
  // should never live in .env.example, so it is intentionally not read here.
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    for (const line of lines) {
      if (!line || line.trim().startsWith("#") || !line.includes("=")) continue;
      const [key, ...rest] = line.split("=");
      const trimmedKey = key.trim();
      if (trimmedKey in result) continue;
      result[trimmedKey] = rest.join("=").trim().replace(/^"|"$/g, "");
    }
  }
  return result;
}
