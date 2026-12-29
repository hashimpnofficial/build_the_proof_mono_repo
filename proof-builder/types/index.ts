import type { DocumentPreview } from "@/lib/proof-blocks";
export type CategorySlug = "marketing" | "programming" | "finance";
export type UserRole = "user" | "mentor" | "partner" | "company";
export type ProofStatus = "Draft" | "Pending Verification" | "Under Review" | "Changes Requested" | "Verified" | "Published" | "Rejected";
export type ProgramStatus = "Draft" | "Pending Approval" | "Approved" | "Published" | "Rejected" | "Archived";
export type ProofBadgeLabel = string;
export type RevenueStatus = "Paid" | "Pending" | "Refunded" | "Payout Pending" | "Paid Out";
export type DeliveryMode = "Online" | "Offline" | "Hybrid";
export type ProviderType = "Build The Proof" | "Partner Institution" | "Mentor";
export type EnrollmentStatus = "In progress" | "Complete" | "Dropped";
export type BatchStatus = "Open" | "Full" | "Closed";

export interface Education { school: string; degree: string; period: string; detail?: string; }
export interface Experience { company: string; role: string; period: string; detail?: string; }
export interface SocialLink { label: string; url: string; }

export interface User {
  avatarUrl?:string|null;
  id: string; username: string; name: string; initials: string; headline: string;
  bio: string; location: string; categories: CategorySlug[]; skills: string[];
  proofCount: number; certificateCount: number; availability?: string;
  email?: string; phone?: string; website?: string; education?: Education[];
  experience?: Experience[]; socialLinks?: SocialLink[];
  role?: UserRole; uid?: string; resumeUrl?: string;
  onboardingStep?: number; onboardingCompletedAt?: string | null;
  allowMessages?: boolean;
}

export interface Proof {
  id: string; slug: string; ownerId: string; owner: string; ownerInitials: string;
  title: string; description: string; category: CategorySlug; skills: string[];
  sourceFlow: "showcase" | "training"; programId?: string; program?: string;
  enrollmentId?: string; batchId?: string;
  provider?: string; deliveryMode?: DeliveryMode; status: ProofStatus;
  badge: ProofBadgeLabel; score?: number; publishedAt?: string; submittedAt: string;
  views: number; likes: number; comments: number; attempts?: number; escalated?: boolean;
  cover: string; files: { name: string; type: string; size: string; url: string }[];
  role?: string; timeline?: string; tools?: string[]; contribution?: string;
  outcome?: string; challenge?: string; links?: string[]; reviewNotes?: string;
}

export interface Program {
  id: string; slug: string; title: string; description: string; category: CategorySlug;
  provider: string; providerType: ProviderType; mentorId?: string; mentorName?: string;
  deliveryMode: DeliveryMode; location?: string;
  price: number; duration: string; level: string; status: ProgramStatus;
  enrollments: number; completion: number; rating: number; workshops: string[];
  skills: string[]; mentor: string; nextCohort: string; maxStudents?: number;
  rejectionReason?: string; approvedAt?: string; createdAt?: string; updatedAt?: string;
}

export interface Category {
  slug: CategorySlug; name: string; description: string; skills: string[];
  proofCount: number; programCount: number; color: string;
}

export interface Batch {
  id: string; programId: string; name: string; startDate: string; endDate: string;
  schedule: string; capacity: number; enrolledCount: number; status: BatchStatus;
  programStatus: ProgramStatus; mentorId?: string;
}

export interface Enrollment {
  id: string; studentId: string; programId: string; batchId: string; mentorId?: string;
  status: EnrollmentStatus; progressPercent: number; joinedAt: string;
  completedAt?: string; proofId?: string;
}

export interface LearningProgress {
  id: string; enrollmentId: string; studentId: string; programId: string; batchId: string;
  mentorId?: string; workshopProgress: number; assignmentProgress: number;
  mentorNotes?: string; updatedAt: string;
}

export interface Certificate {
  id: string; holder: string; holderId: string; proofId: string; proof: string;
  badge: ProofBadgeLabel; status: "Valid" | "Revoked"; issuedAt: string;
  issuer: string; revokedReason?: string;
}

export interface Review {
  id: string; proofId: string; proof: string; builder: string; program?: string;
  provider?: string; category: CategorySlug; submittedAt: string; sla: "On Track" | "Due Soon" | "Overdue" | "Unclaimed 24h+";
  reportStatus: "Ready" | "Generating" | "Not generated" | "Failed";
  decision?: "Approved" | "Changes Requested" | "Rejected"; escalated?: boolean;
  mentorId?: string; comments?: string; decidedAt?: string;
}

export interface Notification {
  id: string; title: string; body: string; time: string; type: string; read: boolean; href: string; recipientId: string;
}

export interface Earning {
  id: string; program: string; date: string; gross: number; share: number; platform: number; status: RevenueStatus;
}

// --- Real backend domain model (proofs, skills, templates, applications). ---
// Kept separate from the legacy types above rather than editing them in
// place — those still back a couple of display-only components, and this
// avoids a sweeping rename across files that don't touch the real API.

export type RealProofStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "REVISION_REQUESTED"
  | "PUBLISHED"
  | "REJECTED"
  | "FEATURED"
  | "ARCHIVED";

export interface SkillDto {
  categoryId: string;
  id: string;
  slug: string;
  name: string;
}

export interface SkillCategoryDto {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
}

export interface ProofTemplateDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  prompts: { field: string; prompt: string; hint: string }[];
  evidenceChecklist: string[];
}

export interface ProofFileDto {
  preview?: DocumentPreview | null;
  mimeType?: string | null;
  filename?: string | null;
  sizeBytes?: number | null;
  id: string;
  kind: "FILE" | "LINK";
  objectId: string | null;
  url: string | null;
  label: string | null;
  description?: string | null;
  presentation?: string | null;
  sortOrder: number;
}

export interface ProofBlock {
  id: string;
  type: "heading" | "text" | "image" | "video";
  value?: string;
  url?: string;
  objectId?: string;
  caption?: string;
  gap?: boolean;
}

export interface ProofDto {
  proofType: string; clientType: string | null; clientName: string | null; showClientName: boolean; durationText: string | null;
  approach: string | null; solution: string | null; keyOutcomes: string | null; methods: string | null;
  visibility: "PUBLIC" | "UNLISTED" | "PRIVATE";
  thumbnailUrl?:string|null;
  /** How often it was opened. Sent with the owner's list, not with a single proof. */
  views?: number;
  id: string;
  ownerId: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  status: RealProofStatus;
  templateId: string | null;
  roleTitle: string | null;
  challenge: string | null;
  contribution: string | null;
  outcome: string | null;
  timelineStart: string | null;
  timelineEnd: string | null;
  sourceChallengeId?: string | null;
  sourceChallengeTag?: string | null;
  tools: string[];
  contentBlocks?: ProofBlock[];
  coverObjectId?: string | null;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  publishedAt: string | null;
  skillCategory: { id: string; name: string } | null;
  skills: { id: string; name: string }[];
  files: ProofFileDto[];
}

export type ApplicationStageValue =
  | "APPLIED"
  | "UNDER_REVIEW"
  | "SHORTLISTED"
  | "INTERVIEW"
  | "HIRED"
  | "REJECTED";

export interface BuilderApplicationDto {
  id: string;
  opportunityId: string;
  opportunity: {
    id: string;
    title: string;
    slug: string;
    type: string;
    workMode: string;
    location: { city: string; region: string | null; country: string } | null;
    company: { id: string; legalName: string; displayName: string; slug: string; logoObjectId: string | null; logoUrl: string | null };
  };
  coverNote: string | null;
  stage: ApplicationStageValue;
  stageChangedAt: string;
  candidateMessage: string | null;
  createdAt: string;
  updatedAt: string;
  withdrawnAt: string | null;
  proofs: { proofId: string; snapshotTitle: string; snapshotSummary: string; snapshotSlug: string; snapshotPublishedAt: string; proofAvailable: boolean; /** Only when one application is opened. */ thumbnailUrl?: string | null }[];
  stageEvents: { id: string; fromStage: ApplicationStageValue | null; toStage: ApplicationStageValue; createdAt: string; /** What the company wrote to the candidate with this move. */ message?: string | null }[];
  interviews?: InterviewDto[];
}

export interface InterviewDto {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  type: "PHONE" | "VIDEO" | "IN_PERSON" | "TECHNICAL" | "PANEL";
  location: string | null;
  /** Always an https address. Older interviews may hold their link in `location`. */
  meetingUrl?: string | null;
  instructions?: string | null;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED" | "RESCHEDULED";
  createdAt: string;
}

export interface PublicOpportunityDto {
  id?: string;
  slug: string;
  title: string;
  type: string;
  workMode: string;
  experienceLevel: string;
  location: { city: string; region: string | null; country: string } | null;
  compensation: { min: number; max: number; currency: string; period: string } | null;
  skills: Array<{ slug: string; name: string; isRequired: boolean }>;
  applicationDeadline: string | null;
  publishedAt: string;
  company: { slug: string; displayName: string; logoUrl: string | null };
  description?: string | null;
  responsibilities?: string | null;
  requirements?: string | null;
  headcount?: number;
  viewer?: { hasApplied: boolean; applicationId: string; applicationStage: string } | null;
}

export interface ChallengeDto {
  id: string;
  companyId: string;
  title: string;
  status: "DRAFT" | "UPCOMING" | "LIVE" | "SUBMISSIONS_CLOSED" | "JUDGING" | "RESULTS_ANNOUNCED" | "COMPLETED" | "ARCHIVED";
  visibility: "PUBLIC" | "PRIVATE";
  format: "STANDARD" | "SPRINT";
  linkedOpportunityId?: string | null;
  startsAt: string | null;
  deadline: string | null;
  resultsDueAt?: string | null;
  resultsDelayed?: boolean;
  publishedAt?: string | null;
  submissionsClosedAt?: string | null;
  resultsPublishedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  company: {
    id?: string;
    displayName: string;
    slug?: string;
    logoUrl?: string | null;
  };
  brief: {
    type?: string; location?: string; experience?: string;
    objective: string;
    requirements: string;
    deliverables: string;
    criteria: string[];
    skills: string[];
    rewards: { rank: number; label: string; amount?: number; currency: string }[];
  };
  coverUrl?: string | null;
  resources?: { objectId: string; url: string | null; name?: string; filename?: string | null; mimeType?: string | null; sizeBytes?: number | null }[];
  submissionCount?: number;
  participantCount?: number;
  interestCount?: number;
  joined?: boolean;
  draft?: { proofId: string | null; note: string; checked: number[] } | null;
  interested?: boolean;
  submission?: ChallengeSubmissionDto | null;
  _count?: { submissions?: number; participants?: number; interests?: number };
  viewer?: {
    isJoined?: boolean;
    hasSubmitted?: boolean;
    submissionId?: string;
  };
  winners?: {
    rank: number;
    builderName: string;
    proofTitle: string;
  }[];
}

export interface ChallengeSubmissionDto {
  id: string;
  proofId: string;
  note: string;
  snapshot: Record<string, unknown>;
  thumbnailUrl?: string | null;
  winnerRank: number | null;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}


/** A proof from the public feed (`GET /public/proofs`), as other builders see it in Explore. */
export interface PublicProofDto {
  id: string; slug: string; title: string; summary: string; description: string;
  status: RealProofStatus; visibility: "PUBLIC" | "UNLISTED" | "PRIVATE";
  proofType: string | null; roleTitle: string | null; durationText: string | null;
  challenge: string | null; contribution: string | null; approach: string | null; solution: string | null;
  keyOutcomes: string | null; outcome: string | null;
  tools: string[]; contentBlocks?: ProofBlock[] | null;
  publishedAt: string | null; thumbnailUrl?: string | null;
  skillCategory: { id: string; name: string; slug: string } | null;
  skills: { id: string; slug: string; name: string }[];
  files: ProofFileDto[];
  owner: { id?: string; displayName: string; username: string | null; avatarUrl?: string | null; allowMessages?: boolean; allowBuilderMessages?: boolean; followers?: number; followed?: boolean };
  metrics: { views: number; bookmarks: number; shares: number };
}

export interface PublicBadgeDto {
  id: string; type: "CHALLENGE_WINNER" | "CHALLENGE_FINALIST" | "CHALLENGE_PARTICIPANT"; label: string; awardedAt: string;
  challenge: { id: string; title: string; company: { displayName: string; slug: string } } | null;
}

/** A builder's profile (`GET /public/builders/:username`). */
export interface PublicBuilderProfileDto {
  id: string; builderId: string; username: string; displayName: string;
  headline: string | null; bio: string | null; location: string | null; domain: string | null;
  availability: "OPEN_TO_WORK" | "OPEN_TO_OFFERS" | "NOT_AVAILABLE" | null;
  avatarUrl: string | null; visibility: "PUBLIC" | "COMPANY_ONLY" | "PRIVATE";
  email: string | null; phone: string | null;
  stats: { proofCount: number; totalViews: number; badgeCount: number; wins: number };
  /** Who follows this builder, whom they follow, and whether the viewer is one of their followers. */
  followers?: number; following?: number; followed?: boolean;
  /** Whether other builders may send this builder a message request. */
  allowBuilderMessages?: boolean;
  badges: PublicBadgeDto[];
  challengeHistory: { id: string; status: string; winnerRank: number | null; submittedAt: string; proofTitle: string; challenge: { id: string; title: string; resultsPublishedAt: string | null; company: { displayName: string; slug: string } } }[];
  skills: { slug: string; name: string; publishedProofCount: number }[];
  experience: { id: string; role: string; company: string; startDate: string; endDate: string | null; isCurrent: boolean; description: string | null }[];
  education: { id: string; institution: string; degree: string | null; field: string | null; startDate: string | null; endDate: string | null; isCurrent: boolean }[];
  socialLinks: { id: string; label: string; url: string }[];
}
