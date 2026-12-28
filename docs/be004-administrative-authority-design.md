# BE004 — Administrative Authority and Concurrency Design

Status: PARTIALLY IMPLEMENTED — INTERNAL SERVICES ONLY (no HTTP/admin endpoints; not approved for production)

## 1. Current Authority Boundary

Currently defined staff roles:
- RIDER
- CHECKER

Internal administrative grant/assignment provisioning services exist in src/inventory/, but no HTTP endpoints or full admin role-management locking policy are implemented or approved for production.

RIDER and CHECKER must never implicitly receive permission to
issue or revoke inventory permission grants or assignments.

## 2. Proposed Administrative Authority

Introduce an explicit ADMIN authority in a separate,
reviewed implementation.

Role existence alone must not bypass active-user,
session, or administrative authorization checks.

Administrative mutation must derive the issuer identity
from trusted authentication context.

Never trust grantedById or assignedById supplied by
an untrusted client.

Administrative authorization must be revalidated within
the mutation transaction. Define and test the locking
protocol for concurrent admin-role revocation before release.

No administrator is created or assigned by this document.

## 3. Cardinality Policy

Inventory permission grants:

For each user, action, and location, unrevoked validity
intervals must not overlap.

Warehouse staff assignments:

For each user and warehouse, unrevoked assignment
intervals must not overlap.

Intervals are half-open: [start, end).

Null end means an open-ended interval.

Revoked and historical rows must be retained.

A new interval starting exactly when the previous
interval ends is not overlapping.

## 4. Proposed Target-User Coordination Lock

Use the existing users row as a stable coordination object
for the authorization subject.

Stock adjustment:
- Open a SERIALIZABLE transaction.
- Acquire FOR SHARE on the target actor's users row.
- Revalidate actor activity and location.
- Check grant cardinality and lock the eligible grant.
- Check assignment cardinality and lock the eligible assignment.
- Read operation registry and execute stock mutation.

Administrative provisioning and revocation:
- Open a SERIALIZABLE transaction.
- Verify administrative authority.
- Acquire FOR UPDATE on the target subject's users row.
- Recheck eligible and overlapping authorization intervals.
- Perform grant, assignment, or revocation mutation.
- Commit with bounded retry for serialization conflicts.

The user coordination lock must be acquired BEFORE
dependent grant and assignment locks on all mutation paths.

Multiple-user administrative operations require a stable
global lock order.

This is a protocol proposal, not an implemented guarantee.

## 5. Revocation Semantics

Record-specific revocation targets one immutable record ID.

Scope-wide revocation must clearly enumerate and revoke
all applicable unrevoked grants or assignments, under
the same coordination lock.

Never report a scope-wide revocation as completed when
another matching authorization remains eligible.

Retain history and issuer attribution.

## 6. Concurrency and Database Boundary

Application-level serialization is insufficient if arbitrary
database clients can bypass the service protocol.

Restrict direct INSERT/UPDATE/DELETE privileges for
authorization tables to approved service identities.

Evaluate PostgreSQL exclusion constraints and/or additional
database-level safeguards for overlapping intervals.

All administrative writes must be transactional.

Retries must revalidate authority and cardinality.

## 7. Mandatory Tests

- Non-admin provisioning denied.
- Inactive administrator denied.
- Administrator role revoked during mutation.
- Client-supplied issuer ID cannot be forged.
- Duplicate grant provisioning denied.
- Overlapping warehouse assignment denied.
- Adjacent non-overlapping intervals accepted.
- Concurrent identical provisioning: at most one commit.
- Provisioning racing with stock adjustment.
- Revocation racing with adjustment and replay.
- Failed authorization causes no stock or ledger mutation.
- Historical records retained after revocation.

## 8. Release Boundary

No ADMIN role bootstrap, administrative endpoint,
production migration, or production authorization change
is authorized by this document.

Inventory API remains disabled until implementation,
tests, and release review are complete.
