# Security Specification — AK 28 Movement Victory Mapping System

## 1. Data Invariants
1. **Identity & Privilege Isolation**: No user may self-assign `super_admin` or `coordinator` during registration; new `/users/{uid}` documents are strictly locked to `role == 'delegate'` unless created by an existing verified `isAdmin()`.
2. **PII Split Collection Isolation**: Emails, telephone numbers, and physical addresses are isolated into `/users/{userId}/private/{docId}` and `/delegates/{delegateId}/private/{docId}`, readable only by the resource owner or a verified Super Admin.
3. **Immutable Ownership & Timestamps**: `ownerId`, `recordedByUid`, `actorUid`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Donation Terminal State Locking**: Once a donation reaches `status == 'verified'` or `'flagged'`, only a verified `isAdmin()` may modify or re-verify it; creators cannot elevate their own donation from `'pending'` to `'verified'`.
5. **Append-Only Audit Logs**: `/auditLogs/{logId}` entries can be created by verified signed-in actors for their own `actorUid` and never updated or deleted via client SDKs.
6. **Zero-Lookup List Enforcement**: All `allow list` rules evaluate `resource.data` or `request.auth.token` directly without `get()` or `exists()`.

## 2. Dirty Dozen Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Assigned Super Admin Registration**: `POST /users/attacker` with `{ role: 'super_admin', uid: 'attacker', ... }`.
2. **Role Escalation Update**: `PATCH /users/delegate1` by `delegate1` changing `{ role: 'super_admin' }`.
3. **Spoofed Unverified Bootstrapped Email**: Request with `email: 'sedadescendant@gmail.com'` and `email_verified: false`.
4. **Cross-User PII Read**: `GET /delegates/del1/private/contact` by non-owner, non-admin user.
5. **Shadow Field Injection on Delegate Create**: `POST /delegates/del9` including extra ghost field `{ isVerifiedAdmin: true }`.
6. **ID Poisoning Attack**: `POST /delegates/../../evil_1kb_id...` failing `isValidId()`.
7. **Owner Spoofing on Donation**: `POST /donations/don9` with `recordedByUid: 'victim_uid'`.
8. **Self-Verifying Donation**: `POST /donations/don9` by non-admin with `status: 'verified'`.
9. **Terminal Donation Tampering**: `PATCH /donations/verified_don` by original delegate modifying `amount`.
10. **Forged Audit Log Impersonation**: `POST /auditLogs/log9` with `actorUid: 'super_admin_uid'`.
11. **Audit Log Deletion / Mutation**: `DELETE /auditLogs/log1` or `PATCH /auditLogs/log1` by any user.
12. **Blanket Unscoped List Scrape**: `LIST /delegates` or `LIST /donations` by unauthenticated or non-authorized caller.
