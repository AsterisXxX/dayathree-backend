# DAYATHREE — Kopi Kuy
## Development Tracker & Technical Handover

| Metadata | Value |
|---|---|
| Last updated | 2026-12-31 |
| Document version | 1.2.0 |
| Project phase | Academic backbone development |
| Environment | Development |
| Current milestone | DEV-03 - next, entry gates pending |
| Current checkpoint | DEV-02 technical completion verified; publication and administrative closure require evidence reconciliation before DEV-03 |
| Backend owner | DAYATHREE Backend Development |
| QA ownership | Separate QA team |
| Documentation authority | Git repository |
| Production sign-off | NOT GRANTED |

> This document is the single source of truth for development
> progress, technical decisions, outstanding work, and agent handover.
> Always reconcile this document with the actual repository and runtime.
> Never treat documentation alone as proof of implementation.

---

## 1. Continuation Checkpoint

### 1.1 Current position

DEV-01 Authentication, Session Management and RBAC is
LOCKED — DEVELOPMENT COMPLETE WITH LIMITATIONS.

DEV-02 Catalog, Cart and Stock Availability has reached
DEVELOPMENT COMPLETE WITH LIMITATIONS for the implemented scope.

Both milestones have been integrated into backend and frontend main
through explicitly approved fast-forward integration.

| Repository | Validated integrated source commit |
|---|---|
| Backend | 47f7368550d2b3bc09fba8be66af5e2152edce48 |
| Frontend | 773191fd39fb06ca65dd47fd5f5859eef09bb9c8 |

| Acceptance dimension | Status |
|---|---|
| DEV-02 implementation | COMPLETE WITH LIMITATIONS |
| Backend final automated regression | PASS: 306/306 |
| Frontend final automated regression | PASS: 434/434 |
| Main integration | VERIFIED |
| Tracker v1.2.0 publication | VERIFY EXACT TRACKER ON REMOTE MAIN |
| QA handover preparation | PENDING FINAL HANDOVER |
| Independent QA acceptance | NOT RUN |
| DEV-02 live runtime deployment | NOT PERFORMED |
| DEV-02 live cross-role E2E | NOT RUN |
| Production sign-off | NOT GRANTED |

The combined 740/740 result represents final local automated
regression. It does not represent live runtime or independent
QA acceptance.

Existing DEV-01 security, session recovery and account isolation
limitations remain applicable.

### 1.2 Immediate next action

1. Reconcile this document with the actual repository state.
2. Verify whether the reviewed tracker v1.2.0 is already present
   on the authoritative remote main branch.
3. If publication is not verified, resume only the outstanding
   documentation checkpoint. Obtain the corresponding approval
   before tracker modification, commit or publication.
4. If publication is verified, do not repeat candidate generation,
   tracker patching, commit or publication.
5. Verify DEV-02 QA handover delivery and administrative closure
   against accepted operator evidence. Complete only outstanding
   handover actions.
6. Once the DEV-02 administrative entry gate is satisfied, begin
   DEV-03 read-only inventory and FEFO investigation.

The presence of this document in a local working tree does not
prove remote publication. Remote publication does not prove
QA handover delivery, independent QA acceptance or deployment.

Publication and handover evidence must be reconciled at the
next continuation checkpoint. Do not create a new documentation
commit solely to make this document attest to its own publication.

Use the integrated application source commits recorded
in Section 5.

A subsequent tracker-only commit may advance the backend
repository HEAD and change the full Git tree hash while
preserving all validated application source files.

Verify application source integrity separately from the
repository commit and full Git tree identity.

Do not repeat completed DEV-01 or DEV-02 implementation
unless a confirmed regression, changed baseline or outstanding
issue requires remediation.

Do not treat GitHub main integration as runtime deployment.

### 1.3 Current restrictions

- No unapproved Git commit, push, merge or branch deletion.
- No unapproved database migration or destructive operation.
- No unapproved service restart or deployment.
- No production deployment.
- No external provider integration during the academic phase.
- No fabricated PASS results.
- No credentials or private infrastructure details in this file.

---

### 1.4 Previous continuation record

> **Historical record — DEV-01 to DEV-02 transition.** The following content is retained for traceability. It does not define the current continuation baseline.

DEV-01 Authentication, Session Management and RBAC has reached
DEVELOPMENT COMPLETE WITH LIMITATIONS for the implemented scope.

Backend and frontend authentication patches have been committed,
explicitly approved for publication, pushed to their respective
authentication branches, and verified against remote references.

| Repository | Published commit |
|---|---|
| Backend | 0b23a69d18243a11a70d988bebe6c243b517f66e |
| Frontend | c8c79dce9fb51b7f752e1287c3470ecfd30664b8 |

Completed development scope:

- Backend authentication and authorization audit.
- Customer registration atomicity and session remediation.
- CORS idempotency header remediation.
- Controlled development database and runtime synchronization.
- Frontend authentication contract and role routing hardening.
- ADMIN-to-Master authentication routing.
- Protected named-route entry checks.
- Customer and staff session cleanup and logout recovery.
- Account identity and selected local state reset.
- Backend targeted automated regression: 107/107.
- Backend post-remediation functional assertions: 48/48.
- Frontend full automated regression: 98/98.
- Controlled publication of both authentication branches.

Independent QA acceptance remains NOT RUN.
Production sign-off remains NOT GRANTED.

Persistent logout recovery, direct route entry during failed
cleanup, in-flight request handling and complete account-level
business state isolation remain outstanding.

### 1.2 Immediate next action

1. Review the tracker v1.1.0 reconciliation diff.
2. Obtain separate approval for the tracker-only commit.
3. Verify that commit and obtain separate push approval.
4. Publish the tracker update to the approved backend branch.
5. Provide the authentication acceptance package to QA.
6. Begin DEV-02 read-only catalog, cart and stock investigation.

Use the published authentication commits as the continuation
baseline. Reconcile actual branches and worktrees before any
new development.

Do not return to an older main baseline and accidentally discard
the authentication changes.

No merge, deployment, service restart or database change is
authorized by this checkpoint.

Do not repeat completed DEV-01 implementation without a
confirmed regression, changed environment or outstanding issue
that requires remediation.

## 2. Project Objective and Scope

DAYATHREE develops the Kopi Kuy application with four operational roles:

- Customer
- Rider
- Checker
- Master

The backend currently uses ADMIN as its administrator role.
The final mapping between ADMIN authority and Master workflows
must be verified during DEV-11.

The academic objective is to complete the internal operational
backbone and synchronize frontend behavior with backend authority.

The target completion date is 2026-12-31.
This is a planning target, not a completion guarantee.

### 2.1 In-scope backbone

- Customer registration, authentication and session lifecycle.
- Staff authentication and role-based authorization.
- Product catalog and real stock availability.
- Customer cart and checkout.
- Persistent order idempotency.
- Rider assignment and order fulfillment.
- Order acceptance, cancellation and timeout.
- Stock reservation, release and consumption.
- Inventory ledger and FEFO allocation.
- Warehouse and pushcart inventory.
- Refill and tomorrow-stock workflows.
- Stock transfer and verification.
- Rider cashier and sales recording.
- Damaged goods reporting.
- Attendance and end-of-day verification.
- Deposit recording and reconciliation.
- Master authorization and stock correction.
- Kuy Bareng collective ordering.
- Operational reports and internal notifications.
- Frontend-backend synchronization.

### 2.2 Deferred scope

External provider-dependent features are deferred during
the academic phase.

These are not removed from the contractual scope.

See Section 11 for the technical debt register.

Dynamic minimum order and Rider simulation are outside
the current development phase.

---

## 3. Development Operating Rules

### 3.1 Agent workflow

For every development milestone:

1. Inspect the current repository state.
2. Review the relevant SOW requirements.
3. Inspect existing source code and API contracts.
4. Inspect the relevant database schema and constraints.
5. Validate existing behavior.
6. Identify confirmed gaps.
7. Define a limited remediation scope.
8. Implement targeted changes.
9. Run developer-level regression tests.
10. Review the complete diff.
11. Update this tracker.
12. Request commit approval.
13. Perform pre-push review.
14. Request separate push approval.
15. Prepare QA acceptance handover.

Work incrementally.

When working through a human-operated terminal, provide
copy-paste-ready commands and inspect the resulting output
before advancing to the next operational step.

### 3.2 Source-code protection

- Preserve unrelated worktree changes.
- Preserve existing QA files and evidence.
- Do not stage unrelated files.
- Do not use blanket git add commands without reviewing scope.
- Do not use destructive Git cleanup commands.
- Do not overwrite existing work without inspection.
- Do not merge unfinished feature branches blindly.
- Do not weaken authorization to make tests pass.
- Do not replace real integrations with dummy success responses.
- Do not modify dependency lockfiles without reviewing impact.

### 3.3 Database protection

- Verify the effective database target before any database operation.
- Development and isolated test databases must remain separate.
- Shell environment variables may override dotenv configuration.
- Never assume that the shell and running service use the same database.
- Never print connection strings containing credentials.
- Use isolated test databases for destructive integration scenarios.
- Use synthetic data for approved functional testing.
- Verify backups before approved schema changes.
- Check existing data preservation after migrations.
- Never reset or truncate a shared development database.
- Stop on unexpected migration or data integrity failures.

### 3.4 Evidence requirements

Use the following execution statuses:

| Status | Meaning |
|---|---|
| PASS | Expected behavior was observed |
| FAIL | Observed behavior violated expectations |
| BLOCKED | A prerequisite prevented execution |
| NOT RUN | Test has not been executed |

Use the following implementation statuses:

| Status | Meaning |
|---|---|
| VERIFIED | Implemented and validated for the stated scope |
| PARTIAL | Some implementation exists but gaps remain |
| LOCAL | Frontend-only or local implementation |
| MISSING | Required implementation not found |
| DEFERRED | Explicitly postponed |
| NOT REVIEWED | Current implementation has not been reviewed |

A successful build is not functional acceptance.

A successful API test is not Flutter end-to-end acceptance.

A healthy development runtime is not production readiness.

### 3.5 Commit convention

Every major commit must contain a structured changelog:

- SUMMARY
- CHANGES
- VALIDATION
- LIMITATIONS
- NEXT STEPS

Reference style:

Backend commit 4c255bb47be99439adff56b4d7ddd3e52449a01d.

Never claim a test passed without corresponding evidence.

---

## 4. Technical Architecture

### 4.1 Backend

| Component | Technology |
|---|---|
| Runtime | Node.js |
| Framework | NestJS |
| Language | TypeScript |
| ORM | Prisma |
| Database | PostgreSQL 17 |
| Database runtime | Docker |
| Service management | systemd |
| External development access | HTTPS tunnel |
| Password hashing | Argon2id |
| Session token generation | Cryptographically secure random bytes |
| Session token storage | SHA-256 token hash |
| API prefix | /api/v1 |

### 4.2 Frontend

| Component | Technology |
|---|---|
| Framework | Flutter |
| Language | Dart |
| API communication | HTTP JSON |
| Authentication | Bearer token |
| API configuration | API_BASE_URL dart-define |
| Checkout retry identity | X-Idempotency-Key |

### 4.3 Environment classification

The currently running backend is DEVELOPMENT.

A publicly reachable HTTPS endpoint does not change
the environment classification to production.

The future production environment will be provisioned separately.

Actual environment addresses, credentials, service configuration
and backup locations must be obtained from the authorized operator.

### 4.4 Data authority

- PostgreSQL is authoritative for persistent business records.
- Backend authorization determines permitted operations.
- Frontend state is a presentation layer, not stock authority.
- Inventory mutations must use authorized transactional operations.
- Order and stock transitions must be consistent.
- Server-side prices override frontend-provided prices.
- Local demo state must not masquerade as persistent business state.

---

## 5. Repository Baseline

### Current validated source baseline

| Repository | Integrated source commit |
|---|---|
| Backend main | 47f7368550d2b3bc09fba8be66af5e2152edce48 |
| Frontend main | 773191fd39fb06ca65dd47fd5f5859eef09bb9c8 |

Backend continuation branch:

    feat/dev02-catalog-stock-20261231

Frontend continuation branch:

    feat/fe-dev02-catalog-stock-20261231

Backend full Git tree at validated integration commit:

    b3ed0ceed070e3f264f4d45acbc9a75376570f18

Frontend full Git tree at validated integration commit:

    cc4ba1cd1f8bee4f6ae8befd4993ff8e0c0cfac2

Both local and remote main references matched these source commits
at DEV-02.8F acceptance.

These are validated application source baselines.

The recorded Git tree hashes identify the complete repository
snapshots at their respective integration commits.

An approved documentation-only commit changes the backend
commit and full Git tree identity. It does not invalidate the
application regression evidence if the application source,
dependencies and other protected files remain unchanged.

For subsequent documentation-only commits, verify the exact
changed-file scope and accepted application source checksums.
Do not require the new full Git tree hash to equal the
historical integration tree hash.

The running backend has not been deployed to the DEV-02 source
baseline. Historical runtime information below must be reconciled
before operational use.

> **Historical repository inventory.** Sections 5.1 through 5.4
> retain the DEV-01-era repository and publication evidence.
> Their earlier commit and branch values are not the current
> continuation baseline.

### 5.1 Backend repository

Repository: AsterisXxX/dayathree-backend

Baseline main commit:

    af7340168646131d3c486a2463886e6aa7491a46

Current local working branch:

    fix/auth-hardening-20261231

Current base:

    af73401

Published DEV-01 authentication commit:

    0b23a69d18243a11a70d988bebe6c243b517f66e

Published branch:

    fix/auth-hardening-20261231

Publication was explicitly approved and verified.
Remote main was preserved.

The tracker v1.1.0 reconciliation is a subsequent
documentation-only change. Resolve its containing commit
using Git after the separate commit approval.

The base commit above is retained as historical evidence.

Existing cleanup branch:

    chore/backend-integration-cleanup

Preserved unfinished order lifecycle branch:

    feat/backbone-order-lifecycle-20261231

Preserved WIP reference:

    b7c39af7466800322ebe0a05ba25b35fe03ce730

The WIP branch contains useful order lifecycle groundwork.
It must be reviewed selectively during DEV-04 through DEV-06.
Do not merge it wholesale.

### 5.2 Frontend repository

Repository: Revaldo-udean/Kopi_kuy

Last reviewed main baseline:

    64c9b57550f018dffae2010ccb5f7a5a87931a48

Existing cleanup branch:

    chore/fe-integration-cleanup

Existing QA fix branch:

    fix/fe-backbone-qa-20261231

Published DEV-01 frontend authentication branch:

    fix/fe-auth-hardening-20261231

Published frontend commit:

    c8c79dce9fb51b7f752e1287c3470ecfd30664b8

Parent commit:

    64c9b57550f018dffae2010ccb5f7a5a87931a48

Publication verified on 2026-12-31 at 10:11:13 WIB.
Remote main and other existing remote branches were preserved.

Frontend and backend repositories are independently versioned.

A backend commit does not establish frontend integration success.

### 5.3 DEV-01 backend committed change scope

| File | Change |
|---|---|
| src/main.ts | CORS idempotency header |
| src/customer-auth/customer-auth.service.ts | Atomic registration |
| src/customer-auth/customer-session.service.ts | Transaction-aware session creation |
| src/customer-auth/customer-auth.service.spec.ts | Authentication unit tests |
| src/customer-auth/customer-session.service.spec.ts | Session creation tests |
| src/customer-auth/customer-session.guard.spec.ts | Session guard tests |
| src/customer-auth/customer-session-lifecycle.spec.ts | Session lifecycle tests |
| src/inventory/inventory-admin.guard.spec.ts | ADMIN authorization tests |
| test/customer-auth.e2e-spec.ts | PostgreSQL integration test |
| DAYATHREE_DEV_TRACKER.md | Development tracker and handover |

Verified backend authentication commit scope: 10 files.

### 5.4 DEV-01 frontend committed change scope

| Area | Scope |
|---|---|
| Authentication routes | 4 files |
| Authentication and session services | 7 files |
| Account and local state models | 6 files |
| Authentication and profile screens | 4 files |
| Authentication-related sheets | 1 file |
| Dedicated authentication tests | 3 files |
| Total | 25 files |

The frontend authentication commit contains 2,750 insertions
and 498 deletions, including formatting changes.

The dependency lockfile was preserved.
The unrelated untracked node_modules directory was excluded.

The exact file inventory is available from the published
commit using Git.

---

## 6. Development Roadmap

| ID | Milestone | Status | Main dependency |
|---|---|---|---|
| DEV-01 | Authentication, Session and RBAC | DEVELOPMENT COMPLETE WITH LIMITATIONS | None |
| DEV-02 | Catalog, Cart and Stock Availability | DEVELOPMENT COMPLETE WITH LIMITATIONS | DEV-01 development checkpoint |
| DEV-03 | Inventory Transactions and FEFO | NEXT - ENTRY GATES PENDING | DEV-02 closure |
| DEV-04 | Customer Order and Idempotency | QUEUED | DEV-02, DEV-03 |
| DEV-05 | Rider Assignment and Order Lifecycle | QUEUED | DEV-04 |
| DEV-06 | Cancellation, Timeout and Reservation | QUEUED | DEV-03, DEV-04, DEV-05 |
| DEV-07 | Refill, Transfer and Tomorrow Stock | QUEUED | DEV-03 |
| DEV-08 | Cashier and Sales | QUEUED | DEV-03, DEV-05 |
| DEV-09 | Damaged Goods | QUEUED | DEV-03 |
| DEV-10 | Attendance, Verification and Deposit | QUEUED | DEV-07, DEV-08, DEV-09 |
| DEV-11 | Master Authority, Correction and Audit | QUEUED | DEV-10 |
| DEV-12 | Kuy Bareng Collective Ordering | QUEUED | DEV-04, DEV-05, DEV-06 |
| DEV-13 | Reporting and Operational Support | QUEUED | Operational modules |
| DEV-14 | Frontend-Backend Synchronization | ONGOING | Per-module integration |
| DEV-15 | Regression and QA Handover | QUEUED | Backbone milestones |

QUEUED means milestone execution has not started.
It does not mean that no existing source code is available.

Frontend synchronization must occur throughout development,
not only at DEV-14.

### 6.1 DEV-01 detailed progress

| Substage | Description | Status |
|---|---|---|
| DEV-01.1 | Runtime and source baseline | COMPLETE |
| DEV-01.2 | Database readiness | COMPLETE |
| DEV-01.3 | Customer authentication audit | COMPLETE |
| DEV-01.4 | Staff authentication, RBAC and CORS audit | COMPLETE |
| DEV-01.5 | API functional validation | COMPLETE |
| DEV-01.6 | Targeted gap remediation | COMPLETE |
| DEV-01.7 | Regression and development synchronization | COMPLETE |
| DEV-01.8 | Backend tracker and controlled publication | COMPLETE |
| DEV-01.FE | Frontend authentication remediation and publication | COMPLETE WITH LIMITATIONS |
| DEV-01.FE9 | Consolidated tracker publication and QA handover preparation | DEVELOPMENT DOCUMENTATION PUBLISHED; INDEPENDENT QA PENDING |

### 6.2 Frontend authentication progress

| Substage | Status |
|---|---|
| FE.1 Baseline audit | COMPLETE |
| FE.2 Source deep audit | COMPLETE |
| FE.3 Contract reconciliation | COMPLETE |
| FE.4 Baseline regression | COMPLETE |
| FE.5 Targeted remediation | COMPLETE |
| FE.6 Full automated regression | PASS |
| FE.7 Technical review | COMPLETE WITH LIMITATIONS |
| FE.8 Controlled publication | PASS |
| FE.9 Tracker reconciliation and QA handover | DEVELOPMENT DOCUMENTATION PUBLISHED; INDEPENDENT QA PENDING |

Development completion does not close outstanding security
issues or substitute for independent QA acceptance.

### 6.3 DEV-02 detailed progress

| Checkpoint | Disposition |
|---|---|
| DEV-02.1A/B | Source and evidence capture accepted |
| DEV-02.2 | Contract reconciliation accepted |
| DEV-02.3 | Baseline and branch preparation accepted |
| DEV-02.4 | Backend implementation accepted |
| DEV-02.5 | Frontend implementation accepted |
| DEV-02.6 | Local regression and synthetic integration accepted |
| DEV-02.7 | Technical acceptance with documented limitations |
| DEV-02.8A | Pre-commit review accepted |
| DEV-02.8B | Structured local commits accepted |
| DEV-02.8C | Continuation branch publication verified |
| DEV-02.8D | Fast-forward readiness accepted |
| DEV-02.8E | Main integration verified |
| DEV-02.8F | Post-integration verification accepted |
| DEV-02.9A | Closure record preparation and evidence inspection accepted |
| DEV-02.9B | Controlled tracker publication; verify accepted publication evidence |
| DEV-02.9C | QA handover and administrative closure; verify accepted handover evidence |

---

## 7. Feature Coverage

> **Coverage reconciliation:** The role-based tables below retain the earlier backbone inventory. For DEV-02 catalog, cart, checkout, history and reorder features, Section 7.6 provides the current implementation disposition. Earlier dummy or missing classifications for those specific features are superseded by Section 7.6. Unrelated role coverage remains unchanged.

This section records the reviewed implementation baseline.

Statuses are not final QA acceptance results.

Authentication implementation coverage now includes both
published backend and frontend changes.

Frontend automated tests verify the stated mocked contracts
and navigation behavior. They do not establish live Flutter
end-to-end acceptance or complete security isolation.

### 7.1 Customer

| Feature | Status | Remaining work |
|---|---|---|
| Registration | VERIFIED | Flutter acceptance |
| Email/password login | VERIFIED | Flutter acceptance |
| Phone/password login | VERIFIED | Flutter acceptance |
| Session identity | VERIFIED | Flutter acceptance |
| Logout and revocation | PARTIAL | API and automated cleanup verified; persistent recovery and independent QA outstanding |
| Email ownership verification | DEFERRED | External provider |
| Phone ownership verification | DEFERRED | External provider |
| Product catalog | PARTIAL | Real availability integration |
| Stock availability | PARTIAL | Authoritative pushcart stock |
| Cart | PARTIAL | Server catalog and stock synchronization |
| Checkout | PARTIAL | Reservation and fulfillment lifecycle |
| Persistent checkout idempotency | PARTIAL | Runtime and cross-role regression |
| Order history | PARTIAL | Remove dummy fallback and verify persistence |
| Order detail | PARTIAL | Flutter API integration |
| Order status tracking | PARTIAL | Rider-driven transitions |
| Cancellation | MISSING | Atomic cancel operation |
| Five-minute acceptance timeout | MISSING | Timeout and stock release |
| Payment gateway | DEFERRED | External provider |
| Maps and GPS | DEFERRED | External provider |

### 7.2 Rider

| Feature | Status | Remaining work |
|---|---|---|
| Staff login | VERIFIED | Flutter acceptance |
| Active assignment lookup | VERIFIED | Assignment edge cases |
| Pushcart stock display | PARTIAL | Full availability regression |
| Incoming orders | LOCAL | Real order API |
| Accept and reject orders | LOCAL | Authorized backend transitions |
| Order preparation | LOCAL | Persistent status |
| Delivery completion | LOCAL | Atomic fulfillment |
| Refill request | PARTIAL | Cross-role regression |
| Refill receipt | PARTIAL | Transfer reconciliation |
| Tomorrow-stock request | PARTIAL | Next-day lifecycle |
| Cashier sales | LOCAL | Persistent sales and stock mutation |
| Damaged goods | LOCAL | Authorized inventory operation |
| Attendance | LOCAL | Persistent attendance |
| Deposit | LOCAL | Reconciliation |
| Monthly sales | PARTIAL | Authoritative reporting |
| Navigation and GPS | DEFERRED | External provider |
| Staff SSO | DEFERRED | External provider |

### 7.3 Checker

| Feature | Status | Remaining work |
|---|---|---|
| Staff login | VERIFIED | Flutter acceptance |
| Warehouse assignment | VERIFIED | Assignment edge cases |
| Warehouse stock | PARTIAL | Scope and pagination |
| Refill request listing | PARTIAL | Warehouse scope review |
| Refill approval | PARTIAL | Full transaction regression |
| Refill rejection | PARTIAL | Full authorization regression |
| Transfer dispatch | PARTIAL | Cross-role acceptance |
| Transfer verification | PARTIAL | Discrepancy handling |
| Transfer settlement | PARTIAL | Discrepancy handling |
| Tomorrow-stock approval | PARTIAL | Next-day dispatch workflow |
| Stock adjustment | PARTIAL | Authority and lock enforcement |
| Damaged goods verification | LOCAL | Persistent verification |
| Attendance verification | LOCAL | End-of-day lock |
| Sales and deposit verification | LOCAL | Persistent reconciliation |
| Stock alerts | PARTIAL | Authoritative availability |
| Staff SSO | DEFERRED | External provider |

### 7.4 Master

| Feature | Status | Remaining work |
|---|---|---|
| ADMIN authentication | VERIFIED | ADMIN-to-Master routing automated tests passed; independent Flutter QA pending |
| ADMIN inventory authority | VERIFIED | Broader Master authority review |
| Warehouse provisioning | PARTIAL | Operational acceptance |
| Product provisioning | PARTIAL | Operational acceptance |
| Pushcart provisioning | PARTIAL | Operational acceptance |
| Permission grants | PARTIAL | Operational acceptance |
| Warehouse staff assignments | PARTIAL | Operational acceptance |
| Master dashboard | LOCAL | Real API integration |
| End-of-day stock correction | LOCAL | Dedicated authorized operation |
| Correction audit | PARTIAL | Immutable audit verification |
| Attendance and deposit oversight | LOCAL | Persistent reporting |
| Master session and logout | PARTIAL | Real session integration and automated recovery tests passed; residual cleanup limitations remain |
| Staff SSO | DEFERRED | External provider |

### 7.5 Kuy Bareng

| Feature | Status | Remaining work |
|---|---|---|
| Create room | PARTIAL | Full validation |
| Join room | PARTIAL | Membership rules |
| Room persistence | PARTIAL | Authorization |
| Add room items | PARTIAL | Membership and status guards |
| Server-side item pricing | PARTIAL | Collective checkout |
| Host authority | MISSING | Host-only operations |
| Room locking | MISSING | Persistent state transition |
| Split bill | LOCAL | Server calculation |
| Collective order | MISSING | Atomic order creation |
| Collective fulfillment | MISSING | Rider integration |
| Room timeout | LOCAL | Server authority |
| External payment | DEFERRED | Payment provider |

### 7.6 DEV-02 authoritative feature coverage

- Replace transactional dummy catalog data with
  authoritative backend product information.
- Expose stock availability from eligible pushcarts.
- Validate mixed-product pushcart feasibility.
- Reconcile cart identity, quantity, stock and price.
- Prevent checkout using stale or invalid catalog data.
- Preserve atomic order idempotency compatibility.
- Validate structured historical items before reorder.
- Disable unsupported dummy split-bill checkout.

| Component | Implementation status |
|---|---|
| Authoritative catalog API | IMPLEMENTED |
| WIB date and expiry policy | IMPLEMENTED |
| Eligible pushcart stock aggregation | IMPLEMENTED |
| Mixed-product feasibility endpoint | IMPLEMENTED |
| Strict frontend catalog parser | IMPLEMENTED |
| Shared catalog state and freshness | IMPLEMENTED |
| Home and Menu catalog presentation | IMPLEMENTED |
| Stable cart identity | IMPLEMENTED |
| Cart stock and price reconciliation | IMPLEMENTED |
| Checkout preflight | IMPLEMENTED |
| Immutable prepared order payload | IMPLEMENTED |
| UUID/SKU enforcement | IMPLEMENTED |
| Idempotency compatibility | IMPLEMENTED |
| Structured order history | IMPLEMENTED |
| Validated reorder | IMPLEMENTED |
| Unsupported split-bill checkout | DISABLED |
| Actual rider operational eligibility | PARTIAL |
| Real gerobak assignment lifecycle | PARTIAL |
| Transactional stock reservation | DEFERRED |

Implementation status is distinct from test status.

---

## 8. API and Data Model Reference

All routes below are relative to the configured API prefix.

The inventory reflects the reviewed backend baseline.
Reinspect controllers before changing API contracts.

### 8.1 Authentication

| Method | Endpoint |
|---|---|
| POST | /auth/login |
| POST | /auth/logout |
| GET | /auth/me |
| POST | /customer-auth/register |
| POST | /customer-auth/login |
| POST | /customer-auth/logout |
| GET | /customer-auth/me |

Staff and Customer sessions are separate security domains.

A token from one domain must not authorize the other domain.

### 8.2 Catalog and Orders

> Historical pre-DEV-02 API inventory. For the current catalog response, eligibility endpoint and checkout identity contract, Section 8.7 is authoritative. Other API contracts remain subject to their respective milestone reviews.

| Method | Endpoint |
|---|---|
| GET | /menu |
| POST | /orders |
| GET | /orders/my |
| GET | /orders/:id |

Existing checkout supports persistent idempotency keys.

Order creation is not yet a complete stock reservation
and Rider fulfillment operation.

### 8.3 Inventory

| Method | Endpoint |
|---|---|
| GET | /inventory/my-assignments |
| GET | /inventory/products |
| GET | /inventory/warehouses |
| GET | /inventory/pushcarts |
| GET | /inventory/locations |
| GET | /inventory/batches |
| GET | /inventory/balances |
| GET | /inventory/movements |
| GET | /inventory/transfers |
| GET | /inventory/grants |
| GET | /inventory/warehouse-assignments |
| GET | /inventory/refill-requests |
| POST | /inventory/products |
| POST | /inventory/warehouses |
| POST | /inventory/pushcarts |
| POST | /inventory/batches |
| POST | /inventory/balances |
| POST | /inventory/adjustments |
| POST | /inventory/transfers/prepare |
| POST | /inventory/transfers/:id/dispatch |
| POST | /inventory/transfers/:id/receive |
| POST | /inventory/transfers/:id/verify |
| POST | /inventory/transfers/:id/settle |
| POST | /inventory/grants |
| POST | /inventory/grants/:id/revoke |
| POST | /inventory/warehouse-assignments |
| POST | /inventory/warehouse-assignments/:id/revoke |
| POST | /inventory/refill-requests |
| POST | /inventory/refill-requests/:id/approve |
| POST | /inventory/refill-requests/:id/reject |
| POST | /inventory/refill-requests/:id/receive |
| POST | /inventory/refill-requests/:id/complete |

### 8.4 Kuy Bareng

| Method | Endpoint |
|---|---|
| POST | /kuy-bareng/rooms |
| POST | /kuy-bareng/rooms/join |
| GET | /kuy-bareng/rooms/:code |
| POST | /kuy-bareng/rooms/:code/items |

### 8.5 Principal data models

Authentication:

- User
- Role
- UserRole
- StaffSession
- Customer
- CustomerSession

Catalog and Orders:

- Product
- CustomerOrder
- CustomerOrderItem
- OrderIdempotency

Inventory:

- Warehouse
- Pushcart
- InventoryLocation
- InventoryBatch
- StockBalance
- StockMovement
- StockTransfer
- StockTransferItem
- StockTransferResolution
- StockTransferAcceptance
- InventoryOperation
- InventoryPermissionGrant
- RiderPushcartAssignment
- WarehouseStaffAssignment
- RefillRequest

Kuy Bareng:

- KuyBarengRoom
- KuyBarengMember

Schema authority: prisma/schema.prisma and migration history.

### 8.6 Existing state machines

Customer order status vocabulary:

    CREATED
    CONFIRMED
    PREPARING
    ON_DELIVERY
    COMPLETED
    CANCELLED

The presence of status values does not prove that
authorized transition endpoints are implemented.

Stock transfer:

    PREPARED
      -> IN_TRANSIT
      -> RECEIVED
      -> VERIFIED
      -> COMPLETED

Refill request:

    PENDING
      -> APPROVED
      -> DISPATCHED
      -> RECEIVED
      -> COMPLETED

Alternative decision:

    PENDING -> REJECTED

Tomorrow-stock approval may retain APPROVED status
with a prepared transfer pending subsequent dispatch.

Do not collapse these independent state machines
into one frontend-only status.

### 8.7 DEV-02 CAT-V1 API contract

#### GET /api/v1/menu

Response envelope:

- snapshotAt: UTC ISO-8601 timestamp.
- businessDate: Asia/Jakarta YYYY-MM-DD.
- availabilityScope: ELIGIBLE_PUSHCARTS.
- items: active authoritative product records.

Each product contains:

- id
- sku
- name
- category
- price
- baseUnit
- isActive
- availableQuantity
- isAvailable

Active zero-stock products remain visible and disabled.

Availability is advisory and does not reserve stock.

#### POST /api/v1/menu/eligible-pushcarts

Request:

    {"items":[{"sku":"PRODUCT-SKU","qty":1}]}

Response:

    {
      "snapshotAt":"<UTC timestamp>",
      "eligiblePushcarts":[
        {"id":"<pushcart UUID>","code":"<code>"}
      ]
    }

The operation performs read-only eligibility evaluation.
It does not create orders, assignments, reservations,
stock movements or payment records.

Aggregate catalog availability does not guarantee
that a single pushcart can fulfill mixed demand.

#### Customer order compatibility

Prepared frontend checkout submits productId, sku
and qty. Legacy SKU-only clients remain compatible.

The backend validates authoritative identity and price.
Existing request hashing and replay semantics are
preserved.

Historical replay with supplied UUID fails closed
when stored identity is missing or inconsistent.

---

## 9. Development Evidence

### 9.1 Historical repository baseline

| Validation | Result |
|---|---|
| Backend historical Jest baseline | PASS: 20 suites, 140 tests |
| Backend historical build | PASS |
| Backend historical Prisma validation | PASS |
| Frontend historical Flutter tests | PASS: 35 tests |
| Frontend historical analyzer | 158 informational findings |
| GitHub CI execution | NOT VERIFIED |

These results belong to the earlier repository baseline.
They are not a full regression of the current local patch.

### 9.2 DEV-01 functional authentication

| Scenario group | Result |
|---|---|
| Customer baseline API validation | PASS: 10/10 |
| Staff baseline API validation | PASS: 16/16 |
| ADMIN baseline API validation | PASS: 9/9 |
| Baseline functional checks | PASS: 35/35 |
| Post-remediation common authorization | PASS: 4/4 |
| Post-remediation Customer authentication | PASS: 17/17 |
| Post-remediation Rider authentication | PASS: 9/9 |
| Post-remediation Checker authentication | PASS: 9/9 |
| Post-remediation ADMIN authentication | PASS: 9/9 |
| Total post-remediation functional regression | PASS: 48/48 |
| Runtime CORS regression | PASS: 5/5 |
| Flutter end-to-end acceptance | NOT RUN |

Post-remediation validation is separate from the earlier
35 baseline checks. Do not combine repeated scenarios
into a unique feature coverage count.

### 9.3 DEV-01 automated regression

| Validation | Result |
|---|---|
| Targeted unit regression | PASS: 14 suites, 97 tests |
| Existing targeted HTTP/session/RBAC E2E | PASS: 5 suites, 9 tests |
| New PostgreSQL customer integration | PASS: 1 suite, 1 test |
| Total targeted automated regression | PASS: 20 suites, 107 tests |
| New unit tests | 36 |
| Production source TypeScript | PASS |
| Build integrity | PASS |
| Git diff whitespace validation | PASS |
| Full repository TypeScript | FAIL: 6 pre-existing errors |
| Full current repository regression | NOT RUN |

The PostgreSQL integration test contains multiple assertions
within one Jest test. Do not count these as additional Jest tests.

### 9.4 PostgreSQL integration coverage

Verified scenarios:

- Registration persistence.
- Password and session token hashing.
- Duplicate email and phone rejection.
- Real PostgreSQL constraint failure.
- Atomic registration rollback.
- Session identity.
- Session expiration.
- Inactive customer rejection.
- Session revocation.
- Synthetic data cleanup.

Integration tests use an isolated test database with
explicit environment and database identity guards.

### 9.5 Database migration synchronization

Previously pending migration directories:

- 20261230_align_users_columns
- 20261231_add_order_idempotency
- 20261231_register_refill_requests

Controlled migration synchronization was performed
during DEV-01 with operator approval.

| Migration validation | Result |
|---|---|
| Backup checksum verification | PASS |
| Exact approved migration scope | PASS |
| Applied migration history | PASS: 10/10 total; 3 newly applied during DEV-01 |
| Pending migrations | 0 |
| Existing table data fingerprints | PASS: 26/26 unchanged |
| Existing refill records | PASS: 7/7 preserved |
| Refill status distribution | 3 APPROVED, 4 COMPLETED |
| New order_idempotency table | Verified |
| Initial order_idempotency records | 0 |
| Runtime preservation during migration | PASS |

Do not rerun migrations based on older handover documents.

Backup archive verification is not equivalent to
a successful restore rehearsal.

Existing schema drift observations must be reviewed
before any future corrective migration.

### 9.6 Runtime synchronization evidence

| Validation | Result |
|---|---|
| NestJS build | PASS |
| Compiled CORS idempotency header | PASS |
| Compiled atomic registration | PASS |
| Compiled transaction-aware session creation | PASS |
| Build artifact checksum | PASS |
| Controlled backend restart | PASS |
| Runtime environment verification | PASS |
| Startup error scan | PASS |
| Local development health | HTTP 200 |
| Public development health | HTTP 200 |
| Allowed-origin CORS checks | PASS: 4/4 |
| Unapproved-origin CORS check | PASS: 1/1 |
| HTTPS tunnel preservation | PASS |
| Short-term runtime stability | PASS |
| Post-restart authentication regression | PASS: 48/48 |

Runtime synchronization completed on 2026-12-31.

These results apply to the development runtime only.

### 9.7 Real API authorization matrix

| Operation | Customer | Rider | Checker | ADMIN |
|---|---|---|---|---|
| Login | 201 | 201 | 201 | 201 |
| Own identity | 200 | 200 | 200 | 200 |
| Cross-auth access | 401 | 401 | 401 | 401 |
| Inventory grants | 401 | 403 | 403 | 200 |
| Warehouse assignments | NOT RUN | 403 | 403 | 200 |
| Logout | 201 | 201 | 201 | 201 |
| Revoked token | 401 | 401 | 401 | 401 |

All executed assertions matched their expected outcomes.

Six final-regression session tokens were revoked and
subsequently rejected by the corresponding identity endpoint.

Synthetic development customer records were retained.

### 9.8 Consolidated validation counts

| Evidence category | Successful executions |
|---|---:|
| Pre-patch functional assertions | 35 |
| Targeted unit tests | 97 |
| Targeted integration tests | 10 |
| Runtime CORS assertions | 5 |
| Post-patch functional assertions | 48 |
| Total | 195 |

The total combines different test categories and repeated
regression scenarios. It is not a unique test-case count.

### 9.9 Historical backend pre-commit evidence

Evidence source: operator terminal output, 2026-12-31.

| Check | Result |
|---|---|
| Working branch | fix/auth-hardening-20261231 |
| Base commit | af73401 |
| Expected source/test files | 9 |
| Actual source/test files | 9 |
| Change scope | PASS |
| Staging area empty | PASS |
| Source diff validation | PASS |
| Build integrity | PASS |
| Production source typecheck | PASS |
| Development health | HTTP 200 |

Final reconciliation verified the ten-file worktree,
tracked and untracked whitespace checks, tracker integrity,
and preservation of the empty staging area.

Local commit scope was subsequently approved.

### 9.10 Frontend authentication regression

| Validation | Result |
|---|---|
| Baseline Flutter regression | PASS: 35/35 |
| Authentication contract tests | PASS: 34/34 |
| Secure storage failure injection | PASS: 17/17 |
| Navigation and route protection tests | PASS: 12/12 |
| Existing feature regression | PASS: 35/35 |
| Final full Flutter regression | PASS: 98/98 across 9 files |
| Failed or skipped tests in final run | 0 |
| Full analyzer errors | 0 |
| Full analyzer warnings | 0 |
| Analyzer informational findings | 161 |
| Baseline informational findings | 158 |
| New SDK import deprecation findings | 3 |
| Protected named routes | 23 |
| Tested source integrity | PASS: 119/119 |
| Dependency lockfile preservation | PASS |
| Independent live Flutter acceptance | NOT RUN |

The full analyzer exited with status 1 because informational
findings remain. No errors or warnings were reported.

The 63 dedicated authentication tests and 35 existing tests
are included in the 98-test final total.

### 9.11 Frontend failure and recovery history

Initial navigation regression FE-P10.5C:

- FAIL: 59 passed, 4 failed out of 63 tests.
- W04, W05, W06 and W07 failed.
- The initial summary parser incorrectly reported zero confirmed
  passes because it expected a successful completion marker.

Isolated diagnostic execution:

- W04, W05 and W06 passed independently.
- W07 failed because the previous dashboard remained present
  during the pending logout transition.

Targeted correction FE-P10.5D:

- Scoped the logout in-progress lock to the navigator.
- Removed the animated transition to the recovery route.
- Preserved existing test assertions.
- Navigation retest: PASS, 12/12.

Combined retest FE-P10.5E:

- PASS: 63/63 dedicated authentication tests.

Final regression FE.6:

- PASS: 98/98 tests.
- Recorded three additional informational SDK deprecations.

The individual contribution of each logout correction was not
isolated. Persistent recovery after termination and all possible
direct route entry paths remain outside the verified test scope.

### 9.12 Controlled repository publication

| Check | Backend | Frontend |
|---|---|---|
| Explicit push approval | Confirmed | Confirmed |
| Published authentication commit | 0b23a69 | c8c79dc |
| Remote commit verification | PASS | PASS |
| Main branch preservation | PASS | PASS |
| Other remote branch preservation | PASS | PASS |
| Local worktree preservation | PASS | PASS |
| Merge | NOT EXECUTED | NOT EXECUTED |
| Deployment | NOT EXECUTED | NOT EXECUTED |

Frontend publication evidence:

- FE.8B pre-push review: PASS.
- FE.8C controlled publication: PASS.
- Publication timestamp: 2026-12-31 10:11:13 WIB.
- Exact committed file scope: 25/25.
- Tested source hashes before and after: 119/119.
- Five password literals confirmed as synthetic test fixtures.
- Development API health before and after: HTTP 200.
- Unrelated dependency directory excluded.

Tracker preparation evidence FE.9A:

- Timestamp: 2026-12-31 10:12:19 WIB.
- Tracker v1.0.1 integrity: PASS.
- Backend publication reference: VERIFIED.
- Local and public development health: HTTP 200.
- Repository and service PID preservation: PASS.

Evidence files remain under operator control.
Do not publish private evidence locations or credentials.

### 9.13 DEV-02 final regression

Evidence references in this tracker use portable checkpoint
identifiers rather than operator-specific filesystem locations.

The operator retains the mapping from each identifier to its
original evidence directory and integrity manifest.

An evidence identifier is not a public download link and does
not establish that the underlying evidence has been uploaded.
Historical evidence identifiers remain valid.

#### Backend

- Jest suites: 29/29 passed.
- Jest tests: 306/306 passed.
- Failed tests: 0.
- Pending tests: 0.
- Production TypeScript compilation: PASS.
- Full test TypeScript compilation: known limitation.
- Six pre-existing inventory test diagnostics remain.
- Local isolated test execution.
- No live database write or runtime deployment.

Evidence directory:

    DEV02.7A3-BE-20261231-171321

#### Frontend

- Flutter tests: 434/434 passed.
- Analyzer errors: 0.
- Analyzer warnings: 0.
- Analyzer informational findings: 155.
- Synthetic widget and mocked HTTP evidence.
- No dependency installation or lockfile modification.

Frontend evidence directory family:

    DAYATHREE-DEV02.7B4-FE-*

#### Combined regression

740/740 final automated tests passed across both
repositories.

Earlier targeted and temporary contract tests are
not added to this final regression count.

Cross-stack synthetic contract validation:

- Backend fixture generation: 11/11 tests passed.
- Frontend fixture consumption: 16/16 tests passed.

These are synthetic contract checks, not live E2E.

### 9.14 DEV-02 controlled publication and main integration

#### Backend

Repository: AsterisXxX/dayathree-backend

Continuation branch:

    feat/dev02-catalog-stock-20261231

Previous main:

    af7340168646131d3c486a2463886e6aa7491a46

Integrated main:

    47f7368550d2b3bc09fba8be66af5e2152edce48

Full Git tree at validated integration commit:

    b3ed0ceed070e3f264f4d45acbc9a75376570f18

DEV-02 commit scope: 10 files.

Cumulative DEV-01 and DEV-02 integration:

- 3 incoming commits.
- 20 changed files.
- 4783 insertions.
- 44 deletions.

Integration evidence:

    DEV02.8EF-BE-20261231-173223

#### Frontend

Repository: Revaldo-udean/Kopi_kuy

Continuation branch:

    feat/fe-dev02-catalog-stock-20261231

Previous main:

    64c9b57550f018dffae2010ccb5f7a5a87931a48

Integrated main:

    773191fd39fb06ca65dd47fd5f5859eef09bb9c8

Full Git tree at validated integration commit:

    cc4ba1cd1f8bee4f6ae8befd4993ff8e0c0cfac2

DEV-02 commit scope: 31 files.

Cumulative DEV-01 and DEV-02 integration:

- 2 incoming commits.
- 54 changed files.
- 11273 insertions.
- 1134 deletions.

Integration reconciliation evidence:

    DAYATHREE-DEV02.8EF-R1-FE-20261231_173412

#### Integration disposition

Both local and remote main refs were verified against
the approved commit SHAs.

No force push, squash, rebase, branch deletion or
new merge commit was performed.

The frontend origin/HEAD resolved SHA changed
consistently with its symbolic origin/main target.

Unexpected ref changes: 0.

Protected source, dependency files, continuation
branches and unrelated working-tree files were
preserved.

GitHub CI execution: NONE REPORTED.

No GitHub CI PASS claim is made.

### 9.15 DEV-02 consolidated acceptance matrix

All PASS classifications below refer to accepted
local automated or synthetic contract evidence.
They do not represent independent QA or live E2E.

| ID | Acceptance objective | Test disposition |
|---|---|---|
| CAT-T01 | Active and inactive product filtering | PASS |
| CAT-T02 | Empty catalog handling | PASS |
| CAT-T03 | Warehouse stock exclusion | PASS |
| CAT-T04 | Rider and pushcart assignment eligibility | PASS |
| CAT-T05 | Quarantine and unavailable bucket exclusion | PASS |
| CAT-T06 | Inclusive expiry and WIB business date | PASS |
| CAT-T07 | Held quantity deduction | PASS |
| CAT-T08 | Multi-batch aggregation and assignment ambiguity | PASS |
| CAT-T09 | Invalid balance rejection | PASS |
| CAT-T10 | Sold-out visibility and disabled ordering | PASS |
| CAT-T11 | Mixed-product pushcart feasibility | PASS |
| CAT-T12 | Authoritative price refresh and reconfirmation | PASS |
| CAT-T13 | Removed products and reduced stock handling | PASS |
| CAT-T14 | Stable cart product identity | PASS |
| CAT-T15 | Structured history and validated reorder | PASS |
| CAT-T16 | Malformed response and network failure handling | PASS |
| CAT-T17 | Refresh race and catalog UI state handling | PASS |
| CAT-T18 | Account switch and session isolation | PASS WITH LIMITATIONS |
| CAT-T19 | Idempotency and unchanged-demand retry | PASS WITH LIMITATIONS |
| CAT-T20 | UUID/SKU conflict rejection | PARTIAL |
| CAT-T21 | Staff inventory regression | PASS |
| CAT-T22 | Transactional stock reservation race | DEFERRED |

Consolidated count:

- PASS, including qualified PASS: 20.
- PARTIAL: 1.
- DEFERRED: 1.

CAT-T20 backend identity enforcement is implemented
and locally tested. Dedicated negative frontend HTTP
payload coverage remains incomplete.

CAT-T22 is assigned to DEV-04 and DEV-06.

### 9.16 DEV-02 evidence reconciliation

The DEV-02.9A backend inspection reverified the final
306-test Jest result, source checksums and accepted main
integration evidence.

Backend evidence:

    DEV02.9A-BE-20261231-173642

Original tracker SHA-256:

    881b6258bf11ed39db2e5b877172f28b7360e46d000ae8fed7331631aafdf491

Proposed closure record SHA-256:

    21f6fe5a8d24537920c62b526e71e88496aa36919d6cebe346e9df23bcde74c6

Exact frontend final regression evidence:

    DAYATHREE-DEV02.7B4-FE-20261231_171347

Frontend evidence was accepted during the corresponding
Windows checkpoints. It was not independently reread from
the backend WSL machine during DEV-02.9A.

No additional automated test execution was performed
during documentation reconciliation.

---

## 10. Known Issues and Outstanding Work

| ID | Issue | Status | Target |
|---|---|---|---|
| AUTH-001 | Checkout CORS header missing | PATCHED | DEV-01 |
| AUTH-002 | Non-atomic customer registration | PATCHED | DEV-01 |
| AUTH-003 | Customer session test coverage | REMEDIATED | DEV-01 |
| AUTH-004 | ADMIN authorization regression | REMEDIATED | DEV-01 |
| AUTH-005 | Flutter registration failure | RETEST REQUIRED | DEV-14 |
| AUTH-006 | Master business-operation authority | PARTIAL | Authentication routing implemented; DEV-11 operational authority review |
| AUTH-007 | Phone normalization policy review | OPEN | DEV-01 follow-up |
| AUTH-008 | Authentication throttling acceptance | NOT RUN | DEV-15 |
| ENV-001 | Shell database URL override | IDENTIFIED | All DB operations |
| ENV-002 | Existing database schema drift | OPEN | Future schema review |
| ENV-003 | Automated CI not established | OPEN | DEV-15 |
| BE-TYPE-001 | Refill DTO test fixture mismatch | OPEN | DEV-07 |
| BE-TYPE-002 | Refill settlement mock type mismatch | OPEN | DEV-07 |
| BE-TYPE-003 | Nullable refill recovery result | OPEN | DEV-07 |
| CAT-001 | Catalog lacks authoritative stock | REMEDIATED WITH LIMITATIONS - LOCAL VALIDATION | DEV-02; runtime QA pending |
| CAT-002 | Frontend static stock and prices | REMEDIATED WITH LIMITATIONS - LOCAL VALIDATION | DEV-02; runtime QA pending |
| INV-001 | Inventory read scope requires review | OPEN | DEV-03 |
| INV-002 | FEFO and reservation regression | OPEN | DEV-03 |
| INV-003 | Transfer discrepancy resolution API | OPEN | DEV-07 |
| INV-004 | Refill warehouse visibility scope | OPEN | DEV-07 |
| INV-005 | Tomorrow-stock dispatch lifecycle | OPEN | DEV-07 |
| ORD-001 | Order creation lacks stock reservation | OPEN | DEV-04 |
| ORD-002 | Rider order assignment missing | OPEN | DEV-05 |
| ORD-003 | Authorized order transitions missing | OPEN | DEV-05 |
| ORD-004 | Customer cancellation missing | OPEN | DEV-06 |
| ORD-005 | Acceptance timeout missing | OPEN | DEV-06 |
| ORD-006 | Order number collision handling | OPEN | DEV-04 |
| ORD-007 | Coupon DTO/schema length mismatch | OPEN | DEV-04 |
| ORD-008 | Checkout retry and cart lifecycle | OPEN | DEV-04 |
| ORD-009 | History and detail synchronization | OPEN | DEV-05 |
| RID-001 | Cashier uses local business state | OPEN | DEV-08 |
| RID-002 | Damaged goods uses local state | OPEN | DEV-09 |
| RID-003 | Attendance and deposit persistence | OPEN | DEV-10 |
| MST-001 | Master dashboard uses demo state | OPEN | DEV-11 |
| MST-002 | End-of-day stock correction authority | OPEN | DEV-11 |
| MST-003 | Correction audit integrity | OPEN | DEV-11 |
| KB-001 | Room membership authorization | OPEN | DEV-12 |
| KB-002 | Room status and host authority | OPEN | DEV-12 |
| KB-003 | Collective checkout missing | OPEN | DEV-12 |
| KB-004 | Split bill uses local calculation | OPEN | DEV-12 |
| KB-005 | Room session cleanup | OPEN | DEV-12 |
| FE-001 | Demo data and silent fallbacks | OPEN | DEV-14 |
| FE-002 | Frontend API error handling | OPEN | DEV-14 |
| FE-003 | Frontend analyzer findings | OPEN | DEV-14 |
| FE-004 | Untracked dependency directory | OPEN | Housekeeping |
| AUTH-FE-01 | ADMIN-to-Master authentication routing | REMEDIATED | Independent QA |
| AUTH-FE-02 | Missing named-route protection | REMEDIATED FOR REVIEWED SCOPE | Independent QA |
| AUTH-FE-03 | Master dummy logout | REMEDIATED | Independent QA |
| AUTH-FE-04 | Permissive customer response parsing | REMEDIATED FOR TESTED CONTRACT | Independent QA |
| AUTH-FE-05 | Signup session and login inconsistency | REMEDIATED | Independent QA |
| AUTH-FE-06 | Simultaneous stored customer and staff sessions | REMEDIATED FOR TESTED SCENARIOS | Independent QA |
| AUTH-FE-07 | Unsupported role handling | REMEDIATED | Independent QA |
| AUTH-FE-08 | Incorrect default development API configuration | REMEDIATED | Release configuration review |
| AUTH-FE-09 | Session establishment failure cleanup | REMEDIATED FOR TESTED SCENARIOS | Independent QA |
| AUTH-FE-10 | Missing dedicated authentication tests | REMEDIATED | 63 dedicated tests |
| AUTH-FE-11 | Cross-account local state leakage | PARTIAL | Complete account isolation |
| AUTH-FE-12 | Misleading unavailable provider controls | REMEDIATED | External integration deferred |
| AUTH-FE-13 | Insufficient authentication widget coverage | REMEDIATED FOR REVIEWED SCOPE | Independent QA |
| AUTH-FE-14 | Persistent logout recovery after app termination | OPEN | Before production acceptance |
| AUTH-FE-15 | Direct route entry during failed logout cleanup | OPEN | Before production acceptance |
| AUTH-FE-16 | In-flight request cancellation and stale callbacks | OPEN | Before production acceptance |
| AUTH-FE-17 | Continuous session monitoring | NOT VERIFIED | Before production acceptance |
| AUTH-FE-18 | Shared demo business state across accounts | OPEN | Relevant operational milestones and final isolation review |

### 10.1 Existing TypeScript failures

These six errors existed before the DEV-01 source patch.

BE-TYPE-001:

    src/inventory/inventory-create-cleanup.spec.ts

Three errors caused by test fixture items missing productName.

BE-TYPE-002:

    src/inventory/inventory-refill-lifecycle.spec.ts

One error caused by a settlement mock inferred as Promise<void>
but supplied with a replayed response object.

BE-TYPE-003:

    src/inventory/inventory-refill-recovery.spec.ts

Two errors caused by a possibly null result.

Fix these during DEV-07 with appropriate regression coverage.

Do not suppress them with blanket type casts or disabled checks.

Production source typechecking currently passes.

### 10.2 DEV-02 remaining limitations

| ID | Limitation | Follow-up |
|---|---|---|
| LIM-01 | Six existing inventory test TypeScript diagnostics | DEV-03 review |
| LIM-02 | Negative frontend identity HTTP coverage incomplete | Subsequent regression |
| LIM-03 | Stock snapshots do not reserve inventory | DEV-04/06 |
| LIM-04 | Rider operational and attendance eligibility incomplete | DEV-05/10 |
| LIM-05 | Actual gerobak selection and assignment incomplete | DEV-05 |
| LIM-06 | Same-token session reset edge case not fully covered | DEV-14/15 |
| LIM-07 | Direct mutable cart fields may bypass listener notification | DEV-04/14 |
| LIM-08 | Eligibility timestamp ordering and WIB boundary edge cases | DEV-04/14 |
| LIM-09 | Direct split-bill disabled-action widget coverage incomplete | DEV-12/15 |
| LIM-10 | Existing payment presentation is not provider-backed | Deferred provider integration |
| LIM-11 | Independent QA outstanding | QA team |
| LIM-12 | Live runtime deployment not performed | Separate approval |
| LIM-13 | Live cross-role E2E not executed | Runtime readiness and QA |
| LIM-14 | External deployment automation not fully verified | Deployment readiness |
| LIM-15 | Inclusive expiry policy not client-confirmed | Business policy confirmation |

Existing DEV-01 limitations remain applicable unless
explicitly superseded by accepted evidence.

---

## 11. Technical Debt Register

| ID | Deferred feature | Reason | Status |
|---|---|---|---|
| TD-001 | Payment gateway and QRIS | External provider dependency | DEFERRED |
| TD-002 | Maps, GPS and navigation | External provider dependency | DEFERRED |
| TD-003 | Staff SSO | External identity provider | DEFERRED |
| TD-004 | External notification delivery | External delivery provider | DEFERRED |
| TD-005 | Email ownership verification | External delivery provider | DEFERRED |
| TD-006 | Phone ownership verification | External OTP provider | DEFERRED |
| TD-007 | Automated password recovery delivery | External delivery provider | DEFERRED |

TD-004 and TD-007 are tracked as provider-dependent
follow-up items. Their detailed contractual scope
must be confirmed before future implementation.

Internal notifications and authorized administrative
account recovery are not automatically excluded.

Academic authentication baseline:

- Local email/password authentication for staff.
- Email or phone/password authentication for Customer.
- Input validation and normalization.
- Unique account identifiers.
- Secure password hashing.
- Revocable sessions.
- Backend role-based authorization.

Do not claim email or phone ownership has been verified.

Deferred provider-dependent items are non-blocking for the
agreed academic phase.

They remain outstanding for contractual completion where
required by the SOW.

### 11.1 Frontend technical debt

| ID | Item | Status |
|---|---|---|
| TD-FE-001 | Three additional SDK material import deprecations | OPEN |
| TD-FE-002 | Existing analyzer and asynchronous context findings | OPEN |
| TD-FE-003 | Persistent logout recovery and route quarantine | OPEN |
| TD-FE-004 | Account-scoped business state isolation | OPEN |
| TD-FE-005 | Explicit future production API configuration | OPEN |
| TD-FE-006 | Google login integration | DEFERRED |

Security-related debt is not waived by academic milestone
completion. Outstanding security issues require remediation
and acceptance before production sign-off.

### 11.2 DEV-02 deferred integration scope

The academic backbone release does not depend on
completion of external provider integrations.

Deferred items include:

- Payment gateway, QRIS and provider-backed refunds.
- Maps and GPS provider integration.
- Staff SSO.
- Email ownership verification.
- Phone ownership verification.
- External notification delivery.
- Automated external password recovery.
- Dynamic minimum order policy.
- Rider simulation.

These items remain outstanding scope or technical
debt. They are not represented as implemented,
contractually waived or client-approved exclusions.

Internal business logic, authorization, inventory
consistency and cross-role synchronization remain
in development scope.

### 11.3 DEV-02 remaining internal technical debt

| Debt ID | Outstanding item | Target |
|---|---|---|
| CAT-DEBT-01 | Negative frontend identity HTTP coverage | Subsequent regression |
| CAT-DEBT-02 | Same-token session reset coverage | DEV-14/15 |
| CAT-DEBT-03 | Direct mutable cart fields and listener coverage | DEV-04/14 |
| CAT-DEBT-04 | Eligibility timestamp ordering and WIB boundary coverage | DEV-04/14 |
| CAT-DEBT-05 | Direct disabled split-bill widget coverage | DEV-12/15 |
| CAT-DEBT-06 | Transactional stock reservation and race coverage | DEV-04/06 |
| CAT-DEBT-07 | Rider operational eligibility and real assignment | DEV-05/10 |
| CAT-DEBT-08 | Inclusive expiry policy client confirmation | Business policy review |

The six existing inventory test TypeScript diagnostics remain
outstanding. Their remediation must be assigned after DEV-03
and DEV-07 scope review.

See Section 10.2 for the complete DEV-02 limitations register.

No technical debt item is closed merely because its target
milestone has been assigned.

---

## 12. QA Acceptance Handover

Developer validation and QA acceptance are separate gates.

The QA team owns independent functional acceptance.

The development team must still perform targeted regression
before handing over each milestone.

| QA group | Acceptance scope | Status |
|---|---|---|
| QA-AUTH | All role login and session flows | NOT RUN |
| QA-CUS | Catalog, cart, checkout and order history | NOT RUN |
| QA-RID | Rider assignment and order fulfillment | BLOCKED |
| QA-INV | Stock availability and inventory integrity | NOT RUN |
| QA-RFL | Refill and transfer lifecycle | NOT RUN |
| QA-CAN | Cancellation versus acceptance | BLOCKED |
| QA-SAL | Cashier and sales stock reconciliation | BLOCKED |
| QA-ATT | Attendance and verification | BLOCKED |
| QA-MST | Master correction and audit | BLOCKED |
| QA-KB | Collective ordering and fulfillment | BLOCKED |
| QA-REP | Operational reports | NOT RUN |

BLOCKED indicates missing or incomplete backbone prerequisites.

### 12.1 DEV-01 acceptance scenarios

- Customer registration through Flutter.
- Duplicate email and phone handling.
- Customer email/password login.
- Customer phone/password login.
- Customer session restoration.
- Customer logout.
- Expired or revoked session handling.
- Rider login and correct role routing.
- Checker login and correct role routing.
- ADMIN authentication and authorized operations.
- Customer/staff token isolation.
- Rider and Checker denial from ADMIN-only endpoints.
- Browser checkout preflight with idempotency header.
- Invalid credential and invalid payload handling.
- Network failure without fabricated success.

ADMIN-to-Master authentication routing has been implemented.
Master business-operation authority remains a DEV-11 concern.

### 12.1.1 Additional frontend acceptance scenarios

All scenarios below remain NOT RUN by independent QA.

| ID | Scenario | Expected outcome |
|---|---|---|
| QA-AUTH-16 | ADMIN login | Correct Master dashboard |
| QA-AUTH-17 | Master logout | Session removed and login displayed |
| QA-AUTH-18 | Protected route without session | Dashboard access denied |
| QA-AUTH-19 | Wrong-role route entry | Access denied |
| QA-AUTH-20 | Unsupported or multiple staff roles | Login or route entry rejected |
| QA-AUTH-21 | Simultaneous stored staff and customer sessions | No ambiguous protected access |
| QA-AUTH-22 | Identity response unavailable | No fabricated authenticated dashboard |
| QA-AUTH-23 | Customer signup | Explicit login required afterward |
| QA-AUTH-24 | Local secure storage cleanup failure | Blocking recovery screen |
| QA-AUTH-25 | Logout cleanup retry | Login only after confirmed local cleanup |
| QA-AUTH-26 | Back navigation during recovery | Previous dashboard not restored |
| QA-AUTH-27 | Remote logout failure | Local cleanup confirmed; warning shown |
| QA-AUTH-28 | Customer account switch | Identity, cart and room selection reset |
| QA-AUTH-29 | Staff account switch | Previous account identity not retained |
| QA-AUTH-30 | Unavailable SSO or Google login | No fabricated provider success |
| QA-AUTH-31 | Unavailable password recovery | No fabricated reset delivery |
| QA-AUTH-32 | App termination during failed logout | Investigate known persistent recovery gap |
| QA-AUTH-33 | Direct route entry during failed logout | Investigate known route quarantine gap |
| QA-AUTH-34 | Pending request during account switch | Investigate stale response isolation |
| QA-AUTH-35 | Shared operational state across accounts | Investigate account-level isolation |

QA-AUTH-32 through QA-AUTH-35 are known-risk investigation
scenarios, not claims of implemented security guarantees.

### 12.1.2 QA execution prerequisites

- Use the exact published authentication commits or a reviewed
  descendant of each commit.
- Use the authorized development API configuration.
- Use operator-provisioned staff test accounts and synthetic
  customer accounts.
- Do not publish account passwords, tokens or personal data.
- Use approved fault injection for storage and network failures.
- Record the actual tested build, scenario, expected result,
  observed result and supporting evidence.
- Keep developer automated results separate from independent
  live Flutter acceptance.
- Do not mark QA-AUTH as PASS while required scenarios remain
  unexecuted or unresolved.

The acceptance package is prepared in this tracker.
Actual delivery to and execution by QA require confirmation.

### 12.2 Cross-role acceptance requirements

Customer -> Rider -> Customer:

    Checkout -> Assignment -> Acceptance
    -> Preparation -> Delivery -> Completion

Customer cancellation versus Rider acceptance:

    Exactly one valid transition wins.
    Stock reservation remains consistent.

Rider -> Checker:

    Refill request -> Approval -> Dispatch
    -> Receipt -> Verification -> Settlement

Rider cashier -> Inventory -> Reports:

    Recorded sale -> Authorized stock movement
    -> Consistent sales report

Checker verification -> Master correction:

    End-of-day verification -> Stock lock
    -> Authorized correction -> Audit record

Kuy Bareng -> Collective order -> Rider:

    Room membership -> Items -> Lock
    -> Collective checkout -> Fulfillment

These are acceptance targets, not completed workflows.

### 12.3 DEV-02 independent QA handover

Handover baseline:

- Backend source commit: 47f7368550d2b3bc09fba8be66af5e2152edce48
- Frontend source commit: 773191fd39fb06ca65dd47fd5f5859eef09bb9c8

QA must record the exact frontend build, backend
runtime version, API base URL and test environment.

Do not assume that GitHub main integration updates
the running API service.

A matching backend runtime and isolated synthetic
test data are required for functional QA.

#### Recommended DEV-02 functional scenarios

| QA scenario | Expected behavior |
|---|---|
| Active catalog | Authoritative products and prices appear |
| Sold-out product | Visible but unavailable for ordering |
| Empty catalog | Explicit empty state; no dummy transaction fallback |
| Network failure | Error or stale state; checkout disabled |
| Catalog refresh | Updated stock and price are reflected |
| Stock reduction | Invalid cart quantity blocks checkout |
| Product removal | Existing line is flagged and removable |
| Price change | Updated price requires reconfirmation |
| Mixed-product demand | Checkout blocked when no single eligible cart exists |
| Reorder | Current identity, stock and price validated |
| Reorder unavailable item | Existing cart preserved; reorder blocked |
| Repeated checkout | Idempotency behavior preserved |
| Account switch | Previous account catalog/cart state isolated |
| Split-bill payment | Unsupported dummy checkout disabled |
| Staff inventory regression | Existing authorized inventory flows preserved |

QA must record PASS, FAIL, BLOCKED or NOT RUN
separately from developer implementation status.

Record expected behavior, actual behavior,
reproduction steps, environment and evidence.

Do not replace existing QA results without retesting.

#### Existing inventory QA sheet

Existing QA records remain historical observations.

The previously reported refill, transfer, held stock,
correction, cross-role authorization and synchronization
issues require targeted retesting during their assigned
milestones.

DEV-02 closure does not imply that all 40 existing
inventory QA cases have passed.

### 12.4 Existing inventory QA backlog routing

Historical inventory QA results must remain unchanged
until the corresponding scenarios are independently retested.

Proposed routing for targeted review:

| QA area | Milestone |
|---|---|
| Authentication and UI authorization | DEV-01 follow-up |
| Inventory balances and transaction invariants | DEV-03 |
| Refill, transfer and tomorrow stock | DEV-07 |
| Master correction and cross-role authorization | DEV-11 |
| Offline, API configuration and synchronization | DEV-14 |
| Complete acceptance regression | DEV-15 |

This routing is not a replacement for the original QA case
identifiers, expected results or observed failures.

DEV-02 completion does not establish a PASS result for the
existing inventory QA backlog.

Independent QA can proceed in parallel with backbone
development, subject to matching runtime and synthetic
test-data readiness.

---

## 13. Business Integrity Requirements

### 13.1 Orders

- Server-side product and price validation.
- Customer-scoped order access.
- Persistent idempotency.
- Same key and same payload must replay consistently.
- Same key and changed payload must be rejected.
- Prevent duplicate stock reservation.
- Prevent unauthorized Rider operations.
- Prevent invalid order status transitions.

### 13.2 Cancellation

- Customer cancellation is permitted before Rider acceptance,
  including when an order has already been assigned.
- An unaccepted order must expire after five minutes.
- Cancellation and acceptance must be atomic competitors.
- Reserved stock must be released exactly once.
- A cancelled order must not be fulfilled.

### 13.3 Inventory

- Inventory changes must be authorized and transactional.
- Available stock must account for held quantities.
- FEFO must respect eligible batch expiry.
- Prevent negative or inconsistent stock.
- Maintain stock movement evidence.
- Refill and transfer retries must not duplicate stock movement.
- Existing warehouse adjustment restrictions must remain intact.

### 13.4 Master correction

After end-of-day verification, stock correction must
be restricted to authorized Master operations.

Do not weaken existing inventory adjustment guards
to implement Master correction.

Implement a dedicated authorized correction workflow
with reason, actor, timestamp and before/after evidence.

### 13.5 Data retention

Photo retention requirement: 60 days, except approved
audit or dispute retention.

Implementation and retention scheduling remain subject
to review during the relevant operational milestone.

---

## 14. Technical Decision Log

| ID | Decision | Date |
|---|---|---|
| DEC-001 | Current runtime is development, not production | 2026-12-31 |
| DEC-002 | Preserve separate development and test databases | 2026-12-31 |
| DEC-003 | Use developer regression before independent QA acceptance | 2026-12-31 |
| DEC-004 | Defer external provider integrations for academic phase | 2026-12-31 |
| DEC-005 | Retain local credential authentication baseline | 2026-12-31 |
| DEC-006 | Preserve existing ADMIN identity during recovery | 2026-12-31 |
| DEC-007 | Make Customer registration and session creation atomic | 2026-12-31 |
| DEC-008 | Allow checkout idempotency header in CORS | 2026-12-31 |
| DEC-009 | Preserve unfinished order lifecycle branch | 2026-12-31 |
| DEC-010 | Require separate operational approvals | 2026-12-31 |
| DEC-011 | GitHub tracker replaces Notion development tracking | 2026-12-31 |
| DEC-012 | Defer unrelated inventory test type errors to DEV-07 | 2026-12-31 |
| DEC-013 | Separate mutable compiler metadata from runtime artifact integrity | 2026-12-31 |
| DEC-014 | Map exact single ADMIN role to Master authentication routing | 2026-12-31 |
| DEC-015 | Retain explicit login after customer registration | 2026-12-31 |
| DEC-016 | Require confirmed local cleanup for account transitions | 2026-12-31 |
| DEC-017 | Use blocking logout recovery and navigator-scoped transition lock | 2026-12-31 |
| DEC-018 | Preserve shared demo operational records pending authoritative integration | 2026-12-31 |
| DEC-019 | Record SDK informational debt without unrelated SDK migration | 2026-12-31 |
| DEC-020 | Publish authentication branches separately without merging | 2026-12-31 |
| DEC-021 | Close implemented development scope with explicit limitations, not production sign-off | 2026-12-31 |

DEC-014 through DEC-019 describe implementation choices
recorded during frontend development.

DEC-020 follows explicit branch-specific push approvals.

DEC-021 records the proposed milestone classification for
tracker reconciliation review. It does not waive security
requirements or constitute independent QA acceptance.

Decisions must not be silently reversed by a replacement agent.

New decisions should be appended with rationale and approval context.

### 14.1 DEV-02 approved catalog decisions

| ID | Decision |
|---|---|
| DEC-CAT-01 | Extend GET /menu with authoritative availability and snapshot metadata. |
| DEC-CAT-02 | Apply Asia/Jakarta business dates and inclusive batch expiry. Null expiry is non-expiring. |
| DEC-CAT-03 | Use product UUID as canonical identity and SKU for backward compatibility. |
| DEC-CAT-04 | Add read-only POST /menu/eligible-pushcarts for mixed-product feasibility. |
| DEC-CAT-05 | Fail closed on invalid, unavailable or stale catalog state. |
| DEC-CAT-06 | Reconcile cart metadata without silently removing invalid demand. |
| DEC-CAT-07 | Disable dummy split-bill checkout until DEV-12. |
| DEC-CAT-08 | Validate pushcart, assignment, rider, balance, bucket and expiry eligibility. |
| DEC-CAT-09 | Preserve existing schema; no migration required for DEV-02. |
| DEC-CAT-10 | Create isolated backend and frontend continuation branches. |
| DEC-CAT-11 | Preserve legacy SKU-only checkout compatibility. |
| DEC-CAT-12 | Validate supplied UUID against the authoritative SKU. |
| DEC-CAT-13 | Preserve the existing idempotency request hash algorithm. |
| DEC-CAT-14 | Validate replay identity against historical order items. |
| DEC-CAT-15 | Submit immutable prepared UUID/SKU/quantity payloads. |
| DEC-CAT-16 | Preserve idempotency keys during same-demand reorder. |
| DEC-CAT-17 | Permit removal of exact stored invalid cart lines. |
| DEC-CAT-18 | Reject demand mutation during asynchronous checkout preflight. |

The inclusive expiry rule is an approved academic
implementation policy. Client confirmation remains
outstanding.

---

## 15. Next Milestone — DEV-03

### 15.1 Entry gates

Required before DEV-03 implementation:

1. DEV-02 closure record reviewed and approved.
2. Central tracker reconciled and published.
3. Backend and frontend baseline commits recorded.
4. Existing continuation branches and evidence preserved.
5. DEV-03 scope and acceptance criteria approved.
6. Read-only inventory and FEFO contract review.
7. Exact continuation branch approval.
8. No unresolved source integrity regression.

Independent QA may proceed in parallel and does not
block DEV-03 development unless a critical dependency
or integrity failure is identified.

### 15.2 Development objectives

DEV-03 — Inventory Transactions and FEFO.

Proposed objectives:

- Reconcile inventory transaction invariants.
- Validate quantityOnHand and quantityHeld semantics.
- Prevent invalid negative or over-held balances.
- Review stock movement and ledger consistency.
- Implement or correct deterministic FEFO allocation.
- Align expiry handling with the approved WIB policy.
- Validate authorized stock mutation paths.
- Review concurrent inventory transaction behavior.
- Synchronize frontend inventory presentation with
  authoritative backend state.
- Address confirmed inventory regression failures
  within the approved DEV-03 scope.

The six known inventory TypeScript diagnostics must
be reviewed against DEV-03 scope before remediation.

Do not prematurely implement DEV-04 order lifecycle,
DEV-06 reservation lifecycle or DEV-07 refill features.

### 15.3 Proposed checkpoint sequence

| Checkpoint | Objective |
|---|---|
| DEV-03.1A/B | Read-only backend and frontend inventory baseline |
| DEV-03.2 | Inventory transaction and FEFO contract reconciliation |
| DEV-03.3 | Confirmed gap reproduction and branch preparation |
| DEV-03.4 | Backend implementation |
| DEV-03.5 | Frontend synchronization |
| DEV-03.6 | Local regression and cross-stack contract validation |
| DEV-03.7 | Technical acceptance |
| DEV-03.8 | Controlled commit and publication |
| DEV-03.9 | Tracker reconciliation and QA handover |

This checkpoint breakdown is proposed and requires
review before DEV-03 implementation.

### 15.4 Scope and operating boundary

This tracker does not itself authorize DEV-03 implementation.

Begin with read-only source and contract reconciliation.

Do not prematurely implement DEV-04 order lifecycle,
DEV-06 reservation lifecycle or DEV-07 refill lifecycle.

Review backend and frontend in parallel. Execute one checkpoint
at a time and obtain explicit approval before source mutation,
branch creation, database actions or publication.

### 15.5 Historical DEV-02 entry plan

> **Historical record — superseded DEV-02 entry plan.** The following content is retained for traceability. It does not define the current continuation baseline.

### Entry checkpoint

DEV-01 authentication source changes are published on both
repositories. Independent QA and the recorded authentication
limitations remain outstanding.

Before DEV-02 source changes, inspect both repositories and
establish continuation branches from the reviewed authentication
commits or approved descendants.

Do not merge or overwrite existing branches automatically.

### Objective

Establish an authoritative catalog, cart and stock
availability foundation before expanding order fulfillment.

### Existing implementation

- Product catalog is persisted.
- GET /menu is implemented.
- Inventory balances and batches are persisted.
- Flutter catalog and cart functionality exist.
- Some frontend stock and pricing values remain static.

### Required investigation

- Menu service and product schema.
- Active product eligibility.
- Active pushcart and Rider assignment eligibility.
- Inventory balance and held quantity.
- Batch expiry and stock buckets.
- Existing Flutter catalog and cart services.
- API response contract and error handling.
- Stock-out behavior and pushcart availability.

### Expected remediation

- Server-authoritative catalog data.
- Server-authoritative stock availability.
- Consistent product identifiers.
- Removal of misleading frontend stock fallback.
- Stock-out handling.
- Regression coverage for availability calculations.

### Boundary

Do not implement order acceptance, payment gateway,
maps or unrelated Master features inside DEV-02.

Order reservation and fulfillment are handled in
their respective subsequent milestones.

### Completion gate

- Existing behavior reviewed.
- Confirmed gaps documented.
- Targeted implementation validated.
- Relevant frontend contract synchronized.
- Regression evidence recorded.
- Tracker updated.
- Commit and push separately approved.

---

## 16. Agent Handover Instructions

> **Current continuation override:** Begin at DEV-03 only after DEV-02 documentation publication and handover closure. Sections 1, 5, 6 and 15 define the current continuation state. Preserve the operating instructions below; any older DEV-02 entry reference is historical.

A replacement developer or AI agent must:

1. Read this document completely.
2. Inspect the actual Git branch, HEAD and worktree.
3. Reconcile the latest commit with this tracker.
4. Confirm the current development milestone.
5. Preserve unrelated changes and unfinished branches.
6. Review the original SOW for detailed contractual requirements.
7. Request missing terminal evidence when necessary.
8. Continue from the documented checkpoint.
9. Avoid repeating completed implementation.
10. Never execute restricted operations without approval.

Initial read-only inspection commands:

    git status --short --branch
    git branch --show-current
    git log -5 --oneline
    git diff --stat
    git diff --cached --stat
    git branch -vv

Do not automatically run migrations, restart services,
change dependencies, reset databases or push branches.

The human operator provides environment-specific access
and approved runtime commands.

This document intentionally excludes credentials,
private infrastructure details and customer records.

### 16.1 DEV-03 continuation safeguards

- Work on backend and frontend in parallel.
- Execute one checkpoint at a time.
- Preserve unrelated files and existing evidence.
- Do not repeat accepted tests without a baseline change
  or a specific unresolved regression.
- Do not install dependencies without approval.
- Do not perform live database writes, migrations,
  deployment or restart without approval.
- Do not commit, push, merge or change branches without
  the corresponding explicit approval.
- Maintain structured commit messages.
- Keep the GitHub tracker as the development source
  of truth.
- Do not claim unverified PASS results.

---

## 17. Tracker Maintenance

Update this document whenever:

- A development milestone changes state.
- A confirmed bug is discovered or remediated.
- An API contract changes.
- A database migration is introduced or executed.
- A test produces new evidence.
- A feature is deferred or returned to scope.
- A commit or push checkpoint changes.
- A technical decision is approved.
- Development is handed over.

Keep the continuation checkpoint current.

Retain historical evidence and decision records.

Do not silently replace FAIL or BLOCKED with PASS.

For a failed test that is subsequently fixed, retain
the original failure context and record the successful retest.

Use Git history for document version history.

Do not create additional duplicate development trackers
unless explicitly requested.

### Activity log template

    Date:
    Milestone:
    Branch:
    Base commit:
    Changes:
    Validation:
    Limitations:
    Approval status:
    Next action:

---

## 18. Activity Log

### 2026-12-31 — Backbone baseline review

- Reviewed backend and frontend repository baselines.
- Reviewed existing Customer, Rider, Checker and Master features.
- Reviewed inventory, order and Kuy Bareng implementation.
- Identified incomplete cross-role workflows.
- Preserved unfinished order lifecycle work.
- Established DEV-01 through DEV-15 roadmap.

### 2026-12-31 — DEV-01 Authentication hardening

- Validated Customer and staff authentication.
- Recovered authorized ADMIN access.
- Identified database environment override.
- Remediated customer registration atomicity.
- Remediated checkout CORS header.
- Added 36 unit tests across five test files.
- Added isolated PostgreSQL integration coverage.
- Completed targeted regression: 20 suites, 107 tests.
- Recorded six pre-existing TypeScript test errors.
- Performed controlled development migration synchronization.
- Validated development runtime.
- Completed nine-file pre-commit review.

### 2026-12-31 — DEV-01 Documentation transition

- Replaced Notion-based development tracking with Git tracking.
- Created DAYATHREE_DEV_TRACKER.md.
- Consolidated roadmap, feature coverage and known issues.
- Consolidated development evidence and QA requirements.
- Recorded technical debt and operational restrictions.
- Established replacement-agent continuation checkpoint.

Current state:

    DEV-01: TECHNICALLY VALIDATED
    Source patch: APPROVED LOCAL COMMIT SCOPE
    Tracker: APPROVED LOCAL COMMIT SCOPE
    Git commit: APPROVED - VERIFY CONTAINING COMMIT
    Pre-push review: NEXT GATE
    Git push: PENDING SEPARATE APPROVAL
    Merge: NOT APPROVED
    QA acceptance: PENDING
    Next milestone: DEV-02

### 2026-12-31 — DEV-01 artifact integrity incident

The initial local commit attempt stopped during build checksum
verification before tracker modification, staging or commit.

Investigation identified one changed file:

    dist/tsconfig.build.tsbuildinfo

TypeScript incremental compilation is enabled.
The metadata modification timestamp is consistent with the
previous noEmit typecheck. This is the likely cause.

| Integrity check | Result |
|---|---|
| Original manifest | 154 files |
| Changed compiler metadata | 1 file |
| Unchanged non-metadata artifacts | PASS: 153/153 |
| Missing artifacts | 0 |
| Unexpected artifacts | 0 |
| Original manifest preservation | PASS |
| Backup integrity | PASS: 4/4 |
| Executable syntax validation | PASS: 3/3 |
| Backend and tunnel preservation | PASS |
| Development health | HTTP 200 |

Resolution:

- Preserved the original checksum manifest.
- Derived a separate runtime artifact manifest from the
  original checksums.
- Excluded exactly one mutable compiler metadata file.
- Verified every retained original checksum.
- Did not regenerate checksums from changed artifacts.
- Did not rebuild, restart or modify the database.

Future integrity policy:

- Preserve original build evidence.
- Separate mutable compiler metadata from runtime artifacts.
- Validate the complete artifact inventory.
- Investigate unexpected additions, removals or mismatches.
- Never refresh checksums merely to bypass a failed gate.
- Do not treat metadata exceptions as permission to ignore
  changes to executable files.

### 2026-12-31 — DEV-01 local commit authorization

- Local commit explicitly approved.
- Expected ten-file scope preserved.
- Artifact integrity blocker resolved.
- Structured commit changelog required.
- Next gate: post-commit verification and pre-push review.
- Push and merge remain separately controlled.

Outstanding limitations:

- Six pre-existing inventory test TypeScript errors.
- Minor existing database schema drift.
- Full current repository regression not executed.
- Full database restoration rehearsal not executed.
- Flutter QA acceptance pending.
- Authentication throttling acceptance not executed.
- External provider-dependent features remain deferred.

### 2026-12-31 — DEV-01 backend publication

- Local authentication commit verified.
- Explicit branch-specific push approval obtained.
- Published commit 0b23a69d18243a11a70d988bebe6c243b517f66e.
- Remote authentication branch verified.
- Remote main and existing branches preserved.
- No merge or deployment performed.

### 2026-12-31 — DEV-01 frontend authentication remediation

- Completed baseline, contract and source-code review.
- Implemented role routing and named-route entry protection.
- Hardened customer identity and session response validation.
- Unified customer and staff logout recovery.
- Added account identity and selected local state reset.
- Marked unavailable provider features without fake success.
- Added 63 dedicated authentication tests.
- Investigated and corrected four initial navigation failures.
- Completed final full regression: 98/98 tests.
- Recorded three additional SDK informational findings.
- Preserved unresolved security and state isolation concerns.

### 2026-12-31 — DEV-01 frontend publication

- Local commit and structured changelog verified.
- Five password literals confirmed as synthetic fixtures.
- Explicit FE.8C branch-specific push approval obtained.
- Published commit c8c79dce9fb51b7f752e1287c3470ecfd30664b8.
- Verified exact 25-file scope and 119 tested source hashes.
- Remote main and other existing branches preserved.
- Development API health remained HTTP 200.
- No merge, backend modification or deployment performed.

### 2026-12-31 — DEV-01 consolidated tracker reconciliation

- Reconciled backend and frontend publication checkpoints.
- Prepared tracker v1.1.0.
- Expanded independent QA acceptance scenarios.
- Preserved historical failure and remediation evidence.
- Recorded remaining authentication security limitations.
- Prepared DEV-02 continuation requirements.

Current state:

    DEV-01 implemented scope: DEVELOPMENT COMPLETE WITH LIMITATIONS
    Backend authentication publication: PASS
    Frontend authentication publication: PASS
    Tracker v1.1.0 commit: PENDING SEPARATE APPROVAL
    Tracker v1.1.0 push: PENDING SEPARATE APPROVAL
    Merge: NOT APPROVED
    Independent QA acceptance: NOT RUN
    Production sign-off: NOT GRANTED
    Next development milestone: DEV-02

---

### 2026-12-31 — DEV-02 catalog contract and implementation

- Accepted backend and frontend baseline evidence.
- Approved DEC-CAT-01 through DEC-CAT-18.
- Implemented authoritative catalog and pushcart eligibility.
- Implemented shared catalog state, cart reconciliation,
  checkout preflight and structured reorder.
- Preserved legacy SKU-only order compatibility and existing
  idempotency request hashing.
- Disabled unsupported dummy split-bill checkout.
- Preserved deferred external provider boundaries.

### 2026-12-31 — DEV-02 final technical acceptance

- Backend final regression: 29 suites, 306/306 tests.
- Frontend final regression: 434/434 tests.
- Combined final automated regression: 740/740.
- Acceptance matrix: 18 PASS, 2 qualified PASS,
  1 PARTIAL and 1 DEFERRED.
- Six pre-existing inventory test TypeScript diagnostics remain.
- Independent QA and live cross-role E2E remain outstanding.

### 2026-12-31 — DEV-02 controlled publication

- Committed 10 backend files and 31 frontend files.
- Published both approved continuation branches.
- Verified exact remote commit SHAs.
- Completed explicitly approved fast-forward integration.

Integrated source commits:

    Backend: 47f7368550d2b3bc09fba8be66af5e2152edce48
    Frontend: 773191fd39fb06ca65dd47fd5f5859eef09bb9c8

- Preserved continuation branches and active worktrees.
- No force push, squash, rebase or branch deletion.
- No new merge commit.
- No runtime deployment, migration or restart.

### 2026-12-31 — DEV-02 frontend ref reconciliation

The initial frontend post-integration guard reported
UNAPPROVED_LOCAL_REF_CHANGE after successful main integration.

Read-only reconciliation established that origin/HEAD
resolved to the newly advanced origin/main commit.

Unexpected ref changes: 0.

Source, validated tree, protected files, unrelated node_modules
and continuation branches were preserved.

### 2026-12-31 — DEV-02 consolidated tracker reconciliation

- Completed DEV-02.9A read-only tracker inspection.
- Verified backend regression and integration evidence.
- Prepared the DEV-02 closure record.
- Reconciled tracker v1.2.0 candidate.
- Preserved historical DEV-01 evidence and operating rules.
- Prepared DEV-03 entry gates and independent QA scope.

Current disposition at candidate preparation:

    DEV-01: LOCKED - DEVELOPMENT COMPLETE WITH LIMITATIONS
    DEV-02: DEVELOPMENT COMPLETE WITH LIMITATIONS
    DEV-02 main integration: VERIFIED
    DEV-02 tracker publication: PENDING
    DEV-02 administrative closure: PENDING
    Independent QA: NOT RUN
    DEV-02 live runtime deployment: NOT PERFORMED
    DEV-02 live cross-role E2E: NOT RUN
    Production sign-off: NOT GRANTED
    Next milestone: DEV-03

---

### 2026-12-31 — DEV-02 tracker candidate refinement

- DEV-02.9B1 external candidate generation passed.
- Original tracker and previous candidate checksums verified.
- Preserved all 18 main sections.
- Reconciled publication-aware continuation instructions.
- Recorded DEV-02.9A as accepted.
- Converted local evidence paths to portable identifiers.
- Distinguished application source integrity from full Git
  tree identity.

The refinement is documentation-only. It does not establish
tracker publication, QA handover delivery, independent QA
acceptance or runtime deployment.

Publication and handover must be verified separately.

---

End of tracker.
