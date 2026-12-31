# DAYATHREE — Kopi Kuy
## Development Tracker & Technical Handover

| Metadata | Value |
|---|---|
| Last updated | 2026-12-31 |
| Document version | 1.1.0 |
| Project phase | Academic backbone development |
| Environment | Development |
| Current milestone | DEV-02 - queued for investigation |
| Current checkpoint | DEV-01 published; tracker reconciliation and QA handover preparation |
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

### 1.3 Current restrictions

- No unapproved Git commit, push, merge or branch deletion.
- No unapproved database migration or destructive operation.
- No unapproved service restart or deployment.
- No production deployment.
- No external provider integration during the academic phase.
- No fabricated PASS results.
- No credentials or private infrastructure details in this file.

---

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
| DEV-02 | Catalog, Cart and Stock Availability | NEXT | DEV-01 development checkpoint |
| DEV-03 | Inventory Transactions and FEFO | QUEUED | DEV-02 |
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
| DEV-01.FE9 | Consolidated tracker publication and QA handover | IN PROGRESS |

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
| FE.9 Tracker reconciliation and QA handover | IN PROGRESS |

Development completion does not close outstanding security
issues or substitute for independent QA acceptance.

---

## 7. Feature Coverage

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
| CAT-001 | Catalog lacks authoritative stock | OPEN | DEV-02 |
| CAT-002 | Frontend static stock and prices | OPEN | DEV-02 |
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

---

## 15. Next Milestone — DEV-02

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

End of tracker.
