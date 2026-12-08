# Campus Lost and Found spec (read before every change)
Students report lost and found items, search them, and claim found items. Admins review evidence before approving a claim.

## Stack
- Node.js. Jest. Server framework and database: Express.js and SQLite (sqlite3 or better-sqlite3)
- Reuse the existing login rules (User.js, validators.js: passwords 8 to 20 characters) for sign-in.

## Architecture rules (do not change)
- Three-tier layered: browser -> AuthGateway -> ReportManager, SearchEngine, ClaimWorkflowEngine -> one relational database.
- AuthGateway checks the session before any protected route.
- The evidence-review rule lives in the Claim entity and the API, not only in the UI (ADR-1, BR-01).
- One pending claim per found item, enforced by a unique index (ADR-2).

## Data
- reports: id, type (Lost or Found), itemName, category, description, date, location, reporterContact, status (OPEN, RESOLVED), createdAt. Index on (type, category, status).
- claims: id, reportId, claimant, privateExplanation, evidenceReviewed, status (PENDING, APPROVED, REJECTED), decidedAt.

## NFRs
- NFR-01: 95% of searches return within 2 s with 1,000 reports.
- NFR-02: restricted data needs sign-in; others get 401 or 403.
- NFR-04: 100 reports in a row all save, each with a unique ID.

## Slice 1: Report and search items (FR-02 to FR-08)
- IReportSubmission, IItemCatalog. UI: report forms, searchable listing with keyword, type, and category filters, and item detail view.
Acceptance criteria:
- AC-R1: Given a signed-in student fills every required field (itemName, category, description, date, location) of a found-item report, then it saves with a unique ID and a time, and shows in search.
- AC-R2: Given a lost-item report missing a required field, then the form/API names each missing field and nothing saves (FR-03).
- AC-R3: Given a search for "backpack" filtered to Found, then only matching found items show, and neither search results nor the report detail view expose the reporter's contact details (FR-08).
- AC-R4: Given 1,000 reports, when a student searches, then results return within 2 s (NFR-01).
- AC-R5: Given a report dated in the future, then it is rejected with a 400 validation error stating the date cannot be in the future, and nothing saves.

## Slice 2: Submit and review a claim (UC-04, FR-09 to FR-12)
- POST /api/reports/{reportId}/claims, GET /api/claims/{claimId}, PATCH /api/claims/{claimId}/review, POST /api/claims/{claimId}/decision. ClaimSubmissionView, AdminReviewView.
Acceptance criteria:
- AC-C1: Given a found item with no pending claim, when a student submits a claim with an explanation, then it returns 201 with status PENDING.
- AC-C2: Given a pending claim on that item, when a second claim is submitted, then it returns 409 (FR-09).
- AC-C3: Given a student who is neither the claimant nor an admin opens the claim, then they get 403 and no explanation (NFR-02).
- AC-C4: Given an admin approves before recording the evidence review, then it returns 422 and stays PENDING; after the review, approval works and the item is marked resolved (BR-01).
- AC-C5: Given a claim is rejected, then its status is set to REJECTED, decidedAt timestamp is recorded, and the item remains available for future claims (FR-11, ADR-2).

## Conventions
- Name each test with its AC-ID. Mark Arrange, Act, Assert.
- If this spec doesn't answer a question, ask me. Don't guess.
