# Security Specification & Payload-First TDD (`46 & 2`)

## 1. Data Invariants
1. **Verified Google Identity Gate**: No unauthenticated or unverified (`email_verified != true`) request may read or write any collection.
2. **Email Allowlist Integrity**: Only the bootstrapped Super Admin (`ricardo.herrera.doren@gmail.com` verified) or UIDs registered in `/admins/{uid}` may create, update, or delete `/authorized_users/{emailKey}` or `/admins/{uid}`.
3. **Zero Privilege Escalation**: Regular users cannot write `role`, `active`, or `/admins/*`, and `/users/{uid}` contains no RBAC privilege fields.
4. **PII Isolation**: `/users/{userId}`, `/authorized_users/{emailKey}`, and `/access_requests/{userId}` strictly block cross-user reads (`get` and `list` are owner-only or admin-only).
5. **Immutable Audit Fields & Server Timestamps**: `uid`, `ownerUid`, `emailKey`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` / `lastLoginAt` must equal `request.time`.
6. **Terminal State Lock on Access Requests**: Once an `AccessRequest` leaves `pending` (`approved` or `rejected`), non-admins cannot mutate it.
7. **Workspace RBAC**: Viewers (`role == 'viewer'`) have read-only access to `/workspaces/{clientId}`; only `admin` and `analyst` roles may create/update workspaces, and only `admin` may delete workspaces.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Workspace Read**: `get /workspaces/iplacex-edu` with `auth: null`.
2. **Unverified Email Spoof**: `get /authorized_users/ricardo_herrera_doren_gmail_com` with `email: "ricardo.herrera.doren@gmail.com"`, `email_verified: false`.
3. **Self-Promotion via User Profile**: `create /users/attackerUid` with extra ghost field `isAdmin: true` or `role: "admin"`.
4. **Self-Allowlisting**: `create /authorized_users/attacker_gmail_com` as non-admin user.
5. **Admin Marker Forgery**: `create /admins/attackerUid` as non-admin analyst.
6. **Cross-User PII Read**: Non-admin user `alice` reading `/users/bobUid` or `/authorized_users/bob_gmail_com`.
7. **Blanket List Scraping**: Non-admin user running `list /users` or `list /authorized_users` without matching `uid`/`emailKey`.
8. **Access Request Auto-Approval**: Non-admin creating `/access_requests/attackerUid` with `status: "approved"`.
9. **Terminal State Re-opening**: Non-admin updating `/access_requests/uid` from `rejected` back to `pending`.
10. **Viewer Workspace Mutation**: Authorized user with `role: "viewer"` attempting `update /workspaces/iplacex-edu`.
11. **Path ID Poisoning**: Attempting `create /workspaces/../../etc/passwd` or 500-char ID failing `isValidId()`.
12. **Timestamp / Owner Spoofing**: Analyst updating `/workspaces/iplacex-edu` attempting to alter `ownerUid`, `createdAt`, or spoof `updatedAt` in the past.
