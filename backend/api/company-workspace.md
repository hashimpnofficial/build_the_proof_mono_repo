# Company workspace API

All routes use /api/v1. The migration must be deployed before the new backend release.

## Access
Company viewers can read dashboard, eligible talent, media and briefs. Recruiters/Admins/Owners can save candidates, create conversations and manage challenges. Company media editing requires Admin/Owner. Challenge submissions and evidence require a recruiter or the owning builder. Platform ADMIN follows existing authorization rules.

## Resources
- GET /companies/:companyId/capabilities, /dashboard-summary, /talent, /talent/:builderId
- PUT/DELETE /companies/:companyId/saved-talent/:builderId; POST /saved-talent/bulk-remove
- GET/PATCH /companies/:companyId/media; POST /media/upload-url and /media/:objectId/complete
- GET/POST /companies/:companyId/challenges
- GET/PATCH /challenges/:challengeId; POST /resources/upload-url, /resources/:objectId/complete, /lifecycle
- GET /public/challenges and /public/challenges/:challengeId
- PUT/GET /challenges/:challengeId/submission (builder; sharing consent required)
- GET /challenges/:challengeId/submissions; PATCH /submissions/:submissionId; PUT /winners
- GET /public/companies/:slug (verified, active, published career pages only)
- POST /companies/:companyId/conversations; GET /conversations
- GET/POST /conversations/:conversationId/messages; POST /read
- GET /notifications; POST /notifications/:notificationId/read
- GET/PATCH /notification-preferences

Messages require a UUID clientMessageId. Retries return the original message. Row locks serialize sends; timestamps are monotonic per conversation. Read watermarks never regress. Company/builder conversation pairs are unique. Notifications and message creation commit together.

Challenge lifecycle: DRAFT ? PUBLISHED ? CLOSED ? COMPLETED; closed/completed challenges can be archived. Publish validates company eligibility, required brief fields and deadline. Submission snapshot and first-submission edit freeze serialize on the challenge row. Winner ranks are unique per challenge. Builder responses omit internal review notes.

Uploads validate declared content type, size, ownership, storage key and completion. Media is company scoped; resources are challenge scoped. Referenced files cannot be deleted.
