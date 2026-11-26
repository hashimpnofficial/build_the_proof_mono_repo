# Validation Rules

Every field-level validation rule, by entity. Strategy and error shapes: [`architecture/validation-and-errors.md`](architecture/validation-and-errors.md).

The system being replaced had **no validation library** in any of its six `package.json` files. Validation was `formRef.current.reportValidity()` — native browser attributes only, with no length limits, no URL checks, no sanitization, and no server-side check of any kind. Every rule below is new.

---

## Shared primitives

Defined once in `lib/validators.ts` and reused everywhere.

| Name | Rule |
|---|---|
| `uuid` | RFC 4122 v4 |
| `httpsUrl` | valid URL, **`https` scheme only**, ≤ 500 chars |
| `slug` | `^[a-z0-9]+(?:-[a-z0-9]+)*$`, ≤ 80 |
| `email` | valid email, ≤ 254, lowercased, trimmed |
| `password` | 8–128 characters with a lowercase letter and an uppercase letter, number or symbol (as implemented; the design below says 12–128) |
| `shortText(n)` | trimmed, 1…n |
| `longText(n)` | trimmed, 0…n |
| `markdownText(n)` | trimmed, ≤ n, **rejects HTML** |
| `isoDate` | ISO 8601, coerced to `Date` |
| `futureDate` | `isoDate`, must be > now |
| `pastOrPresentDate` | `isoDate`, must be ≤ now |
| `hexColor` | `^#[0-9a-fA-F]{6}$` |
| `countryCode` | ISO 3166-1 alpha-2, uppercased |
| `currencyCode` | ISO 4217, uppercased |
| `positiveInt` | integer ≥ 1 |

### Three global rules

**`.trim()` runs before length checks.** `"   "` fails `min(1)` rather than passing as three characters.

**Every body schema is `.strict()`.** An unknown key is `422` naming the key, never a silent drop. `{ "tittle": "…" }` is reported; `{ "status": "VERIFIED" }` is reported loudly rather than ignored.

**HTML is rejected, not sanitized.** Long-form fields are Markdown; anything matching `/<[a-z][\s\S]*>/i` is `422`. Rejecting is safer than sanitizing — an out-of-date sanitizer silently starts letting things through, whereas an over-strict rejection produces a visible, reportable error.

---

## VR — Authentication

| # | Field | Rule | Error |
|---|---|---|---|
| **VR-01** | `email` | valid, ≤ 254, unique case-insensitively | `EMAIL_ALREADY_REGISTERED` |
| **VR-02** | `password` | 8–128 characters, lowercase plus uppercase/number/symbol (`backend/src/lib/validators.ts`). **Design intent was 12–128 with no composition rules; the code never matched it. Decide which policy is wanted, then change the code and the forms together (the browser rule lives in each app's `lib/password-rule.ts`).** | `VALIDATION_FAILED` |
| **VR-03** | `password` | not in the 10,000 most common | `PASSWORD_TOO_WEAK` |
| **VR-04** | `displayName` | 2–120 | `VALIDATION_FAILED` |
| **VR-05** | `role` at registration | `BUILDER` or `COMPANY_USER` only | `VALIDATION_FAILED` |
| **VR-06** | `newPassword` | must differ from the current | `VALIDATION_FAILED` |

No composition rules — no "one uppercase, one digit, one symbol". Length and a common-password check are what actually correlate with strength; composition rules produce `Password1!` and nothing more.

---

## VR — Proof

| # | Field | Rule |
|---|---|---|
| **VR-07** | `title` | required, 5–160 |
| **VR-08** | `summary` | required, 10–280 |
| **VR-09** | `description` | required, ≥ 50, ≤ 10,000, Markdown, no HTML |
| **VR-10** | `skillCategoryId` | required, uuid, exists, `isActive` |
| **VR-11** | `skillIds` | required, 1–12, all exist and active, no duplicates |
| **VR-12** | `roleTitle` | ≤ 120 |
| **VR-13** | `challenge`, `contribution`, `outcome` | ≤ 4,000 each, Markdown, no HTML |
| **VR-14** | `timelineStart` | date, not in the future |
| **VR-15** | `timelineEnd` | date, ≥ `timelineStart` |
| **VR-16** | `tools` | ≤ 20 items, each 1–60 chars, no duplicates |
| **VR-17** | `templateId` | uuid, exists, `isActive` |
| **VR-18** | `slug` | never accepted from a client |
| **VR-19** | `status` | never accepted from a client |

> VR-10 is the fix for a real defect. The old create form never asked for a category; it defaulted to the first enrolled program's category, else `"programming"`.
>
> VR-11 replaces `String(form.get("skills")).split(",").map(s => s.trim())` — a naive comma-split producing free-text skills, which is how `Next.js`, `NextJS` and `next js` became three different skills.

### Evidence

| # | Field | Rule | Error |
|---|---|---|---|
| **VR-20** | evidence count | ≤ 20 per proof (files + links) | `PROOF_EVIDENCE_LIMIT_REACHED` |
| **VR-21** | `filename` | 1–255 | `VALIDATION_FAILED` |
| **VR-22** | `mimeType` | in the purpose's allowlist | `FILE_TYPE_NOT_ALLOWED` |
| **VR-23** | `sizeBytes` | integer ≥ 1, ≤ 25 MB | `FILE_TOO_LARGE` |
| **VR-24** | proof total | ≤ 100 MB | `PROOF_STORAGE_QUOTA_EXCEEDED` |
| **VR-25** | actual bytes | magic bytes must match `mimeType` | `FILE_CONTENT_MISMATCH` |
| **VR-26** | actual size | must match the declared `sizeBytes` | `FILE_SIZE_MISMATCH` |
| **VR-27** | link `url` | `httpsUrl` | `VALIDATION_FAILED` |
| **VR-28** | link `label` | ≤ 120 | `VALIDATION_FAILED` |

VR-25 is the check the old system had nowhere: `storage.rules` enforced size only, with no MIME restriction at all.

### Lifecycle

| # | Rule | Error |
|---|---|---|
| **VR-29** | submission gate: title, summary, description ≥ 50, category, ≥ 1 skill, ≥ 1 `READY` evidence — **all** failures reported | `PROOF_TRANSITION_BLOCKED` |
| **VR-30** | revision reason: ≥ 20, ≤ 2,000 | `REVIEW_REASON_REQUIRED` |
| **VR-31** | rejection reason: ≥ 20, ≤ 2,000 | `REVIEW_REASON_REQUIRED` |
| **VR-32** | featured count ≤ 6 | `PROOF_FEATURED_LIMIT_REACHED` |

---

## VR — Builder profile

| # | Field | Rule | Error |
|---|---|---|---|
| **VR-33** | `username` | required, 3–40, `^[a-z0-9]+(?:-[a-z0-9]+)*$` | `VALIDATION_FAILED` |
| **VR-34** | `username` | not reserved (`admin`, `api`, `support`, `about`, `login`, `settings`, `proofs`, `companies`, `builders`, `public`, `health`) | `VALIDATION_FAILED` |
| **VR-35** | `username` | globally unique, case-insensitive | `USERNAME_TAKEN` |
| **VR-36** | `username` | immutable once a verified proof exists | `USERNAME_IMMUTABLE` |
| **VR-37** | `headline` | ≤ 160 |
| **VR-38** | `bio` | ≤ 2,000, Markdown, no HTML |
| **VR-39** | `location`, `availability` | ≤ 120 |
| **VR-40** | `pronouns` | ≤ 40 |
| **VR-41** | `websiteUrl` | `httpsUrl` |
| **VR-42** | `phone` | ≤ 32, `^[+]?[0-9\s\-()]+$` |
| **VR-43** | `skillIds` | ≤ 30, all active, no duplicates |
| **VR-44** | `role`, `verificationStatus`, any count | **never accepted** | `VALIDATION_FAILED` |

### Experience and education

| # | Field | Rule |
|---|---|---|
| **VR-45** | `organisation` / `institution` | required, 1–200 |
| **VR-46** | `title` | required (experience), 1–160 |
| **VR-47** | `degree`, `fieldOfStudy` | ≤ 160 each |
| **VR-48** | `description` | ≤ 2,000 |
| **VR-49** | `startDate` | required, not in the future |
| **VR-50** | `endDate` | ≥ `startDate`; **must be `null` when `isCurrent`** |
| **VR-51** | entry count | ≤ 30 experience, ≤ 15 education |

VR-50: `isCurrent: true` with an `endDate` is a contradiction and is rejected, not silently resolved. Silently clearing one of the two loses information the user typed.

### Social links

| # | Rule |
|---|---|
| **VR-52** | ≤ 10 links |
| **VR-53** | `label` 1–40, unique within the set |
| **VR-54** | `url` `httpsUrl` |

---

## VR — Company

| # | Field | Rule | Error |
|---|---|---|---|
| **VR-55** | `legalName` | required, 2–200 |
| **VR-56** | `displayName` | required, 2–120 |
| **VR-57** | `description` | ≤ 4,000, Markdown, no HTML |
| **VR-58** | `industry` | `Industry` enum |
| **VR-59** | `sizeBand` | `CompanySizeBand` enum |
| **VR-60** | `website` | `httpsUrl` |
| **VR-61** | `foundedYear` | integer, 1800 … current year |
| **VR-62** | `brandColor` | `hexColor` |
| **VR-63** | `careerHeadline` | ≤ 160 |
| **VR-64** | `careerAbout` | ≤ 4,000 |
| **VR-65** | `slug` | unique | `COMPANY_SLUG_TAKEN` |
| **VR-66** | `slug` | immutable after first publish | `COMPANY_SLUG_IMMUTABLE` |

### Offices

| # | Field | Rule |
|---|---|---|
| **VR-67** | `label` | required, 1–120 |
| **VR-68** | `addressLine1` | required, 1–200 |
| **VR-69** | `addressLine2` | ≤ 200 |
| **VR-70** | `city` | required, 1–120 |
| **VR-71** | `region` | ≤ 120 |
| **VR-72** | `postalCode` | ≤ 20 |
| **VR-73** | `country` | required, `countryCode` |
| **VR-74** | office count | ≤ 50 |

### Team

| # | Field | Rule | Error |
|---|---|---|---|
| **VR-75** | invite `email` | valid, ≤ 254 |
| **VR-76** | invite `role` | `CompanyRole` except `OWNER` | `CANNOT_GRANT_OWNER` |
| **VR-77** | invite | no active membership for that email | `MEMBER_ALREADY_EXISTS` |
| **VR-78** | invite | no pending invitation for that email | `INVITE_ALREADY_PENDING` |
| **VR-79** | accept | authenticated email == invited email | `INVITE_EMAIL_MISMATCH` |
| **VR-80** | accept | not expired, not consumed | `INVITE_EXPIRED` |
| **VR-81** | role change | `ADMIN` may not grant or revoke `OWNER` | `CANNOT_GRANT_OWNER` |
| **VR-82** | remove / demote | never the last `OWNER` | `LAST_OWNER_CANNOT_BE_REMOVED` |
| **VR-83** | transfer | target is an active member, and not the caller | `VALIDATION_FAILED` |

### Verification

| # | Rule | Error |
|---|---|---|
| **VR-84** | prerequisites: `legalName`, `website`, ≥ 1 office, ≥ 1 document — **all** failures reported | `COMPANY_VERIFICATION_INCOMPLETE` |
| **VR-85** | submittable only from `UNVERIFIED` or `REJECTED` | `COMPANY_VERIFICATION_NOT_SUBMITTABLE` |
| **VR-86** | rejection reason ≥ 20, ≤ 2,000 | `VERIFICATION_REASON_REQUIRED` |
| **VR-87** | suspension reason ≥ 20 | `VALIDATION_FAILED` |
| **VR-88** | documents ≤ 10 per company | `VALIDATION_FAILED` |

---

## VR — Opportunity

| # | Field | Rule | Error |
|---|---|---|---|
| **VR-89** | `title` | required, 5–160 |
| **VR-90** | `type` | required, `OpportunityType` enum |
| **VR-91** | `workMode` | required, `WorkMode` enum |
| **VR-92** | `experienceLevel` | required, `ExperienceLevel` enum |
| **VR-93** | `description` | ≤ 20,000; **≥ 100 at publish**, Markdown, no HTML |
| **VR-94** | `responsibilities`, `requirements` | ≤ 10,000 each |
| **VR-95** | `skills` | ≤ 20; **≥ 1 at publish**; all active, no duplicates |
| **VR-96** | `officeId` | belongs to this company; **required at publish unless `REMOTE`** | `OFFICE_REQUIRED_FOR_WORK_MODE` |
| **VR-97** | `locationText` | ≤ 160 |
| **VR-98** | compensation | all-or-nothing; `min ≤ max`; both `positiveInt` | `COMPENSATION_RANGE_INVALID` |
| **VR-99** | `compensationCurrency` | `currencyCode` |
| **VR-100** | `compensationPeriod` | `CompensationPeriod` enum |
| **VR-101** | `headcount` | integer ≥ 1, ≤ 999 |
| **VR-102** | `applicationDeadline` | **must be in the future at publish** | `OPPORTUNITY_DEADLINE_PASSED` |
| **VR-103** | `hiringManagerId` | an active member of this company |
| **VR-104** | `type`, `title`, `slug` | **frozen once `PUBLISHED`** | `OPPORTUNITY_FIELD_FROZEN` |
| **VR-105** | publish gate | **all** unmet conditions reported | `OPPORTUNITY_INCOMPLETE` |

---

## VR — Application

| # | Field | Rule | Error |
|---|---|---|---|
| **VR-106** | `coverNote` | ≤ 2,000, plain text |
| **VR-107** | `proofIds` | ≤ 5, no duplicates | `PROOF_ATTACHMENT_LIMIT_REACHED` |
| **VR-108** | each proof | owned by the applicant | `PROOF_NOT_OWNED_BY_APPLICANT` |
| **VR-109** | each proof | `VERIFIED` or `FEATURED` | `PROOF_NOT_ATTACHABLE` |
| **VR-110** | attach / detach | only at `APPLIED` or `PROOF_REVIEW` | `PROOF_ATTACHMENTS_FROZEN` |
| **VR-111** | duplicate application | unique `(opportunityId, builderId)` | `APPLICATION_ALREADY_EXISTS` |
| **VR-112** | applicant | not a member of the hiring company | `CANNOT_APPLY_TO_OWN_COMPANY` |
| **VR-113** | opportunity | `PUBLISHED`, deadline not passed | `APPLICATION_CLOSED` |
| **VR-114** | `toStage` | `ApplicationStage` except `REJECTED` |
| **VR-115** | backward step | exactly one ordinal | `APPLICATION_BACKWARD_STEP_INVALID` |
| **VR-116** | backward step | `note` required, ≥ 5 | `STAGE_NOTE_REQUIRED` |
| **VR-117** | `HIRED` | only from `OFFER` | `APPLICATION_INVALID_TRANSITION` |
| **VR-118** | terminal | no transition out of `HIRED` / `REJECTED` | `APPLICATION_TERMINAL` |
| **VR-119** | rejection `reason` | ≥ 20, ≤ 2,000 | `REJECTION_REASON_REQUIRED` |
| **VR-120** | `candidateMessage` | ≤ 1,000 |
| **VR-121** | `internalNote` | ≤ 4,000 |
| **VR-122** | `expectedUpdatedAt` | must match current | `CONCURRENT_MODIFICATION` |
| **VR-123** | bulk `applicationIds` | 1–100, all in the caller's company |

---

## VR — Query parameters

Applied to every list endpoint.

| # | Parameter | Rule |
|---|---|---|
| **VR-124** | `limit` | integer 1–100, default 20 |
| **VR-125** | `cursor` | base64url, decodable | `INVALID_CURSOR` (`400`) |
| **VR-126** | `sort` | one of a fixed per-endpoint allowlist |
| **VR-127** | `order` | `asc` \| `desc`, default `desc` |
| **VR-128** | `q` | ≥ 2, ≤ 100 |
| **VR-129** | enum filters | exact match, uppercase |
| **VR-130** | date filters | ISO 8601 |
| **VR-131** | unknown parameter | `422 VALIDATION_FAILED` naming it |

> VR-126 is why SQL injection through a sort column is structurally impossible: `sort` is a zod enum mapped to a column, never a passthrough.
>
> VR-131 matters more than it looks. A typo'd filter that silently returns unfiltered data is a worse failure than an error, because nobody notices.

---

## Cross-field rules

Rules involving more than one field, enforced in the service after schema validation passes.

| Rule | Fields |
|---|---|
| `timelineEnd ≥ timelineStart` | proof |
| `endDate ≥ startDate` | experience, education |
| `endDate` is `null` when `isCurrent` | experience, education |
| `compensationMin ≤ compensationMax`, all-or-nothing with currency and period | opportunity |
| `officeId` required unless `workMode = REMOTE` | opportunity |
| `officeId` and `hiringManagerId` belong to the same company | opportunity |
| every `skillId` belongs to an active skill | proof, profile, opportunity |
| every `proofId` is owned by the applicant and is `VERIFIED`/`FEATURED` | application |
| `newPassword ≠ currentPassword` | auth |

---

## Test checklist

Every schema needs:

- [ ] the valid case
- [ ] each individual invalid case, asserting the **field path** in `details.fieldErrors`
- [ ] an unknown-key case, proving `.strict()`
- [ ] a whitespace-only case for every required string, proving `.trim()` runs first
- [ ] an HTML-injection case for every Markdown field
- [ ] boundary values: exactly at the minimum, exactly at the maximum, one below, one above
- [ ] for every multi-condition gate: a case with **several** conditions unmet, asserting that **all** are returned

**131 rules.** The last checklist item is the one most often skipped and most often missed by users — a form that reveals its requirements one round trip at a time is a form people abandon.
