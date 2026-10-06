# API — Files

3 generic endpoints, plus the per-resource upload-url endpoints documented in their own files.

Design and rationale: [`../architecture/file-storage.md`](../architecture/file-storage.md)

---

## The two-step upload

**Bytes never transit the API.** The client uploads directly to object storage using a presigned URL; the server issues the URL and then verifies what actually landed.

```
1  POST  <resource>/upload-url   → { objectId, uploadUrl, requiredHeaders, expiresAt }
2  PUT   <uploadUrl>             → direct to storage, bytes never touch the API
3  POST  <resource>/:objectId/complete → server HEADs + inspects magic bytes → READY
```

Step 3 is not optional bookkeeping. The presigned URL constrains `Content-Type` and `Content-Length`, but a client controls both headers — step 3 is where the server checks what really arrived.

An object at `PENDING` is invisible to every read path. It is not a file until it is `READY`.

---

## Upload-url endpoints by resource

| Endpoint | Purpose | MIME allowlist | Max |
|---|---|---|---:|
| `POST /proofs/:id/files/upload-url` | `PROOF_EVIDENCE` | pdf, png, jpeg, webp, zip, docx, pptx, xlsx | 25 MB |
| `POST /proofs/:id/cover/upload-url` | `PROOF_COVER` | png, jpeg, webp | 5 MB |
| `POST /builder-profile/avatar/upload-url` | `AVATAR` | png, jpeg, webp | 2 MB |
| `POST /builder-profile/resume/upload-url` | `RESUME` | pdf, doc, docx | 10 MB |
| `POST /companies/:id/logo/upload-url` | `COMPANY_LOGO` | png, jpeg, webp | 2 MB |
| `POST /companies/:id/verification/documents/upload-url` | `VERIFICATION_DOC` | pdf, png, jpeg | 10 MB |

All take the same body and return the same shape.

### Request

```json
{
  "filename": "campaign-case-study.pdf",
  "mimeType": "application/pdf",
  "sizeBytes": 6710886
}
```

| Field | Required | Rules |
|---|:-:|---|
| `filename` | ✅ | 1–255. Used only for display — **never part of the storage key** |
| `mimeType` | ✅ | must be in the purpose's allowlist |
| `sizeBytes` | ✅ | integer ≥ 1, ≤ the purpose's cap |

### Response `200`

```json
{
  "data": {
    "objectId": "e5f6a7b8-…",
    "uploadUrl": "https://s3.ap-south-1.amazonaws.com/build-the-proof/proofs/9f1c8b2e-…/evidence/e5f6a7b8-….pdf?X-Amz-Algorithm=…&X-Amz-Signature=…",
    "expiresAt": "2026-08-06T11:00:00.000Z",
    "requiredHeaders": { "Content-Type": "application/pdf" }
  }
}
```

The client **must** send `requiredHeaders` on the `PUT`, or the signature will not match.

The **storage key is never returned.** It is an internal identifier and appears in no response, public or private.

### Errors

| Status | Code | When |
|---|---|---|
| `422` | `FILE_TYPE_NOT_ALLOWED` | `details.allowed` lists the allowlist for this purpose |
| `413` | `FILE_TOO_LARGE` | `details.maxBytes` |
| `422` | `PROOF_STORAGE_QUOTA_EXCEEDED` | proof total would exceed 100 MB. `details.currentBytes`, `details.limitBytes` |
| `422` | `PROOF_EVIDENCE_LIMIT_REACHED` | 20 evidence items already |
| `409` | `PROOF_NOT_EDITABLE` | proof is not in an editable state |
| `403` | *(resource-specific)* | caller lacks permission |
| `429` | `RATE_LIMITED` | > 20 per minute per user |

---

## Step 2 — the direct upload

```http
PUT https://s3.ap-south-1.amazonaws.com/build-the-proof/proofs/…?X-Amz-Signature=…
Content-Type: application/pdf
Content-Length: 6710886

<binary>
```

Made **by the client, directly to storage**. The API is not involved and cannot report on it. A `403` here means the URL expired — request a new one.

The URL is valid for 15 minutes and is single-use in practice: completing the object makes a second `PUT` pointless, and the sweeper removes anything never completed.

---

## Step 3 — complete

```
POST /proofs/:id/files/:objectId/complete
POST /proofs/:id/cover/:objectId/complete
POST /builder-profile/avatar/:objectId/complete
POST /builder-profile/resume/:objectId/complete
POST /companies/:id/logo/:objectId/complete
POST /companies/:id/verification/documents/:objectId/complete
```

No body. The server:

1. `HEAD`s the object and compares the real `Content-Length` with the declared `sizeBytes`;
2. reads the first 4 KB and confirms the **magic bytes** match the declared MIME type;
3. for images, checks the minimum dimensions;
4. marks the `StorageObject` `READY` and links it to the resource;
5. for single-instance purposes (avatar, resume, logo), deletes the previous object **after** the new one is ready.

### Response `201` (evidence)

```json
{
  "data": {
    "id": "f6a7b8c9-…",
    "kind": "FILE",
    "originalName": "campaign-case-study.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 6710886,
    "url": "https://s3.…?X-Amz-Signature=…",
    "sortOrder": 0,
    "createdAt": "2026-08-06T10:32:00.000Z"
  }
}
```

### Errors

| Status | Code | When |
|---|---|---|
| `409` | `UPLOAD_NOT_COMPLETED` | nothing was PUT to the presigned URL |
| `422` | `FILE_CONTENT_MISMATCH` | magic bytes contradict the declared type. `details.declared`, `details.detected` |
| `422` | `FILE_SIZE_MISMATCH` | real size differs from the declared size |
| `422` | `IMAGE_TOO_SMALL` | below the minimum dimensions. `details.minWidth`, `details.minHeight` |
| `404` | `NOT_FOUND` | unknown `objectId`, or it belongs to another user |

A `.exe` renamed to `.pdf` and uploaded with `Content-Type: application/pdf` passes step 1 and **fails here**:

```json
{
  "error": {
    "code": "FILE_CONTENT_MISMATCH",
    "message": "The uploaded file's content does not match its declared type.",
    "details": { "declared": "application/pdf", "detected": "application/x-msdownload" },
    "requestId": "01JBQ…"
  }
}
```

The object is marked `FAILED` and deleted. This is the check the old system had nowhere — `storage.rules` enforced size only, with **no MIME restriction at all**, and the proof file input carried no `accept` filter.

---

## `GET /files/:objectId/url` → `200`

Issue a fresh signed read URL.

```json
{
  "data": {
    "url": "https://s3.…?X-Amz-Signature=…",
    "expiresAt": "2026-08-06T11:30:00.000Z",
    "originalName": "campaign-case-study.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 6710886
  }
}
```

### Access rules

| Object | Who may obtain a URL | TTL |
|---|---|---:|
| Evidence on a `VERIFIED`/`FEATURED` proof | anyone, including anonymous | 1 h |
| Evidence on any other proof | owner, claiming reviewer, platform admin | 5 min |
| Proof cover | as its evidence | 1 h |
| Avatar | per the profile's visibility tier | 1 h |
| **Resume** | **owner and platform admin only** | 5 min |
| Company logo | anyone, if the company is verified and not suspended | 1 h |
| Verification document | company `OWNER`/`ADMIN`, platform admin | 5 min |

Evaluated **at issue time**, in the service, using the same policy functions as every other read. It is not a bucket policy and not a property of the object, so revoking access is instant rather than waiting for a stale public URL to be forgotten.

The bucket blocks all public access. **No object is reachable without a signed URL**, which replaces `allow read: if true` on the old proof path — under which a draft's evidence was fetchable by anyone who guessed the URL.

| Status | Code | When |
|---|---|---|
| `404` | `NOT_FOUND` | unknown, `PENDING`, or the caller is not entitled to know it exists |
| `403` | `FORBIDDEN` | entitled to know it exists but not to read it — e.g. a company admin requesting an applicant's resume |

### Embedded URLs

Responses that include files — a proof, a portfolio, a company profile — embed a fresh signed URL per file, so the common case needs no second round trip. `GET /files/:objectId/url` exists for refreshing an expired URL on a long-lived page.

---

## `DELETE /files/:objectId` → `204`

Delete an object and its bytes. Owner or platform admin.

Refused if the object is still referenced — `409 FILE_IN_USE`. Detach it from the resource first; the resource-specific delete endpoint (`DELETE /proofs/:id/files/:fileId`) does both in the right order.

---

## Client integration

```ts
async function uploadEvidence(proofId: string, file: File) {
  const { data: presign } = await api.post(`/proofs/${proofId}/files/upload-url`, {
    filename: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
  });

  await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: presign.requiredHeaders,
    body: file,
  });

  const { data: evidence } = await api.post(
    `/proofs/${proofId}/files/${presign.objectId}/complete`
  );
  return evidence;
}
```

Three notes for anyone porting the old client:

1. **The proof must exist before evidence is attached.** The old code uploaded first, passing the literal string `"draft"` as the proof ID, so every one of a user's uploads landed in `proofs/{uid}/draft/` and same-named files across two proofs silently overwrote each other. The API makes that impossible: `proofId` is in the path.
2. **`sizeBytes` is an integer.** The old client stored a formatted display string (`"6.4 MB"`), which is why no total could be computed and no quota enforced.
3. **A failed `PUT` needs no cleanup.** Request a new URL and retry; the sweeper removes `PENDING` objects after 60 minutes.
