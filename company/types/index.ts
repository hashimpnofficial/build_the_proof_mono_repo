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
  id: string; username: string; name: string; initials: string; headline: string;
  bio: string; location: string; categories: CategorySlug[]; skills: string[];
  proofCount: number; certificateCount: number; availability?: string;
  email?: string; phone?: string; website?: string; education?: Education[];
  experience?: Experience[]; socialLinks?: SocialLink[];
  role?: UserRole; uid?: string; resumeUrl?: string;
  onboardingStep?: number; onboardingCompletedAt?: string | null;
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

// --- Real backend domain model (company, offices, team, opportunities, applications). ---
// Kept separate from the legacy types above rather than editing them in
// place — this avoids a sweeping rename across files that don't touch the
// real API.

export type CompanyRoleValue = "OWNER" | "ADMIN" | "RECRUITER" | "HIRING_MANAGER" | "VIEWER";
export type VerificationStatusValue = "UNVERIFIED" | "PENDING" | "PUBLISHED" | "REJECTED";

export interface SkillDto {
  id: string;
  slug: string;
  name: string;
  categoryId?: string;
}

export interface SkillCategoryDto {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
}

export interface CompanyDto {
  id: string;
  slug: string;
  legalName: string;
  displayName: string;
  description: string | null;
  industry: string | null;
  sizeBand: string | null;
  website: string | null;
  foundedYear: number | null;
  logoUrl: string | null;
  brandColor: string | null;
  careerHeadline: string | null;
  careerAbout: string | null;
  isCareerPageLive: boolean;
  publishedAt: string | null;
  isSuspended: boolean;
  createdAt: string;
  updatedAt: string;
  memberCount: number;
  yourRole: CompanyRoleValue | null;
}

export interface OfficeDto {
  id: string;
  label: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  region: string | null;
  postalCode: string | null;
  country: string;
  isPrimary: boolean;
}

export interface MemberDto {
  id: string;
  role: CompanyRoleValue;
  status: "ACTIVE" | "REMOVED";
  joinedAt: string;
  user: { id: string; displayName: string; email: string };
}

export interface InviteDto {
  id: string;
  email: string;
  role: CompanyRoleValue;
  status: "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED";
  expiresAt: string;
  createdAt: string;
  invitedBy: { id: string; displayName: string };
}

export interface VerificationStatusDto {
  publishedAt: string | null;
  isSuspended: boolean;
  suspendedAt: string | null;
  suspensionReason: string | null;
  documents: { id: string; label: string | null; createdAt: string }[];
}

export interface OpportunityDto {
  id: string;
  skillCategoryId?: string | null;
  educationRequirement?: string | null;
  slug: string;
  companyId: string;
  title: string;
  description: string | null;
  responsibilities: string | null;
  requirements: string | null;
  type: string;
  workMode: string;
  experienceLevel: string;
  office: { id: string; label: string; city: string; country: string } | null;
  locationText: string | null;
  skills: Array<{ skill: { id: string; slug: string; name: string }; isRequired: boolean }>;
  compensation: { min: number; max: number; currency: string; period: string } | null;
  headcount: number;
  applicationDeadline: string | null;
  hiringManager: { id: string; displayName: string } | null;
  status: "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  closedAt: string | null;
  archivedAt: string | null;
  applicationCount: number;
  newApplicationCount?: number;
}

export type ApplicationStageValue =
  | "APPLIED"
  | "UNDER_REVIEW"
  | "SHORTLISTED"
  | "INTERVIEW"
  | "HIRED"
  | "REJECTED";

export interface CompanyApplicationDto {
  id: string;
  opportunityId: string;
  builderId: string;
  coverNote: string | null;
  stage: ApplicationStageValue;
  stageChangedAt: string;
  rejectionReason: string | null;
  candidateMessage: string | null;
  internalNote: string | null;
  createdAt: string;
  updatedAt: string;
  withdrawnAt: string | null;
  applicant: { id: string; username: string; displayName: string; headline: string | null; avatarUrl: string | null; skills: { id: string; name: string }[] };
  proofs: { proofId: string; snapshot?: { roleTitle?:string|null;clientName?:string|null;durationText?:string|null;tools?:string[];skills?:{id:string;name:string}[];contentBlocks?:{id:string;type:string;value?:string;url?:string;objectId?:string;caption?:string}[]; description?:string; challenge?:string|null; contribution?:string|null; outcome?:string|null; approach?:string|null; solution?:string|null; keyOutcomes?:string|null; methods?:string|null; files?:{mimeType?:string|null;filename?:string|null;id:string;label:string|null;description?:string|null;url:string|null;objectId:string|null}[] }; snapshotTitle: string; snapshotSummary: string; snapshotSlug: string; snapshotPublishedAt: string|null; proofAvailable: boolean; thumbnailUrl?: string|null }[];
  stageEvents: { id: string; fromStage: ApplicationStageValue | null; toStage: ApplicationStageValue; actorId: string | null; /** Private to the team. */ note: string | null; /** Sent to the candidate. */ message: string | null; createdAt: string }[];
  interviews: InterviewDto[];
}

export interface InterviewDto {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  type: "PHONE" | "VIDEO" | "IN_PERSON" | "TECHNICAL" | "PANEL";
  location: string | null;
  meetingUrl: string | null;
  /** The candidate reads these; `notes` stay with the team. */
  instructions: string | null;
  notes: string | null;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED" | "RESCHEDULED";
  createdAt: string;
}

export interface CandidateProfileDto {
  userId: string;
  username: string;
  headline: string | null;
  bio: string | null;
  location: string | null;
  phone: string | null;
  avatarObjectId: string | null;
  resumeObjectId: string | null;
  user: {
    email: string | null;
    displayName: string;
  };
  skills: { skill: { id: string; slug: string; name: string } }[];
  experience: { id: string; company: string; role: string; startDate: string; endDate: string | null; isCurrent: boolean; description: string | null }[];
  education: { id: string; institution: string; degree: string | null; field: string | null; startDate: string | null; endDate: string | null; isCurrent: boolean; description: string | null }[];
  socialLinks: { id: string; label: string; url: string }[];
}

export interface StageCounts {
  APPLIED: number; UNDER_REVIEW: number; SHORTLISTED: number;
  INTERVIEW: number; HIRED: number; REJECTED: number;
}

// Talent discovery — the same public proof directory the marketing site uses
// (GET /public/proofs), browsed here from inside an authenticated company session.
export interface PublicProofDto {
  id: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  roleTitle: string | null;
  tools: string[];
  publishedAt: string | null;
  status: string;
  owner: { username: string | null; avatarObjectId: string | null; visibility: string };
  skills: { id: string; slug: string; name: string }[];
  files: { id: string; kind: "FILE" | "LINK"; objectId: string | null; url: string | null; label: string | null; sortOrder: number }[];
  metrics: { views: number; bookmarks: number; shares: number };
}
