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

// --- Real backend public DTOs (proof directory + builder portfolio, tickets 207/211). ---
// Kept separate from the legacy types above — those still back the other,
// unmigrated pages in this app (home/categories/programs/mentors/partners/
// companies/contact/login/certificates), which are out of scope for the
// Proof Builder / Company Management modules this backend implements.

export interface ProofContentBlock {
  id: string;
  type: string;
  value?: string;
  url?: string;
  objectId?: string;
  caption?: string;
}

export interface PublicProofDto {
  thumbnailUrl?: string|null;
  skillCategory?:{id:string;name:string;slug:string};
  id: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  approach?:string|null; solution?:string|null; keyOutcomes?:string|null; methods?:string|null; clientName?:string|null; durationText?:string|null;
  roleTitle: string | null;
  challenge: string | null;
  contribution: string | null;
  outcome: string | null;
  timelineStart: string | null;
  timelineEnd: string | null;
  tools: string[];
  contentBlocks?: ProofContentBlock[];
  publishedAt: string | null;
  status: string;
  owner: { id?: string; displayName?:string;avatarUrl?:string|null; username: string | null; avatarObjectId: string | null; visibility: string; allowMessages?: boolean; allowBuilderMessages?: boolean; followers?: number; followed?: boolean };
  skills: { id: string; slug: string; name: string }[];
  files: { mimeType?:string|null;filename?:string|null;sizeBytes?:number|null; id: string; kind: "FILE" | "LINK"; description?:string|null; presentation?:string; url?:string|null; objectId: string | null; label: string | null; sortOrder: number }[];
  metrics: { views: number; bookmarks: number; shares: number };
}

export interface PublicBuilderProfileDto {
  avatarUrl?:string|null;
  id: string;
  builderId?: string;
  username: string;
  headline: string | null;
  bio: string | null;
  avatarObjectId: string | null;
  location: string | null;
  domain?: string | null;
  showEmail: boolean;
  showPhone: boolean;
  allowMessages: boolean;
  email: string | null;
  phone: string | null;
  visibility: string;
  badges: { id: string; type: string; label: string; awardedAt: string; challenge: { id: string; title: string; company: { displayName: string; slug: string } } }[];
  challengeHistory: { id: string; status: string; winnerRank: number | null; submittedAt: string; proofTitle: string; challenge: { id: string; title: string; resultsPublishedAt: string | null; company: { displayName: string; slug: string } } }[];
  skills: { slug: string; name: string; publishedProofCount: number }[];
  experience: { id: string; company: string; role: string; startDate: string; endDate: string | null; isCurrent: boolean; description: string | null }[];
  education: { id: string; institution: string; degree: string | null; field: string | null; startDate: string | null; endDate: string | null; isCurrent: boolean; description: string | null }[];
  socialLinks: { id: string; label: string; url: string }[];
}
