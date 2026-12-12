/**
 * Payload-First Security Rule Verification Spec for 46 & 2
 * Covers the Dirty Dozen adversarial payloads against DRAFT_firestore.rules / firestore.rules.
 */
export interface AdversarialTestCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  targetPath: string;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  mitigatingPillar: string;
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 'DD-01',
    collection: 'workspaces',
    operation: 'get',
    auth: null,
    targetPath: 'workspaces/iplacex-edu',
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 1/4: isAuthorizedMember() requires verified Firebase Auth',
  },
  {
    id: 'DD-02',
    collection: 'authorized_users',
    operation: 'get',
    auth: { uid: 'spoof-1', email: 'ricardo.herrera.doren@gmail.com', email_verified: false },
    targetPath: 'authorized_users/ricardo_herrera_doren_gmail_com',
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 6/Email Spoofing Guard: isVerifiedUser() enforces email_verified == true',
  },
  {
    id: 'DD-03',
    collection: 'users',
    operation: 'create',
    auth: { uid: 'user-1', email: 'user1@example.com', email_verified: true },
    targetPath: 'users/user-1',
    payload: { uid: 'user-1', email: 'user1@example.com', displayName: 'User 1', role: 'admin', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 2: isValidUserProfile() hasOnly() rejects shadow RBAC fields',
  },
  {
    id: 'DD-04',
    collection: 'authorized_users',
    operation: 'create',
    auth: { uid: 'user-2', email: 'user2@example.com', email_verified: true },
    targetPath: 'authorized_users/user2_example_com',
    payload: { emailKey: 'user2_example_com', email: 'user2@example.com', role: 'admin', active: true },
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 4: allow create strictly restricted to isAdmin()',
  },
  {
    id: 'DD-05',
    collection: 'admins',
    operation: 'create',
    auth: { uid: 'analyst-1', email: 'analyst@example.com', email_verified: true },
    targetPath: 'admins/analyst-1',
    payload: { uid: 'analyst-1', email: 'analyst@example.com' },
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 4: admins collection writable only by verified isAdmin()',
  },
  {
    id: 'DD-06',
    collection: 'users',
    operation: 'get',
    auth: { uid: 'alice-uid', email: 'alice@example.com', email_verified: true },
    targetPath: 'users/bob-uid',
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 6: PII isolation restricts get to owner or isAdmin()',
  },
  {
    id: 'DD-07',
    collection: 'authorized_users',
    operation: 'list',
    auth: { uid: 'alice-uid', email: 'alice@example.com', email_verified: true },
    targetPath: 'authorized_users',
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 8: list checks existing().emailKey == emailToKey(token.email) || isAdmin()',
  },
  {
    id: 'DD-08',
    collection: 'access_requests',
    operation: 'create',
    auth: { uid: 'req-1', email: 'req@example.com', email_verified: true },
    targetPath: 'access_requests/req-1',
    payload: { uid: 'req-1', email: 'req@example.com', displayName: 'Req', note: 'hi', status: 'approved' },
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 2/6: access_requests create forces incoming().status == "pending"',
  },
  {
    id: 'DD-09',
    collection: 'access_requests',
    operation: 'update',
    auth: { uid: 'req-1', email: 'req@example.com', email_verified: true },
    targetPath: 'access_requests/req-1',
    payload: { status: 'pending' },
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 4.6: Terminal State Lock blocks non-admin updates once status != pending',
  },
  {
    id: 'DD-10',
    collection: 'workspaces',
    operation: 'update',
    auth: { uid: 'viewer-1', email: 'viewer@example.com', email_verified: true },
    targetPath: 'workspaces/iplacex-edu',
    payload: { clientName: 'Hijacked' },
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 4: isAuthorizedEditor() blocks viewer role mutations',
  },
  {
    id: 'DD-11',
    collection: 'workspaces',
    operation: 'create',
    auth: { uid: 'analyst-1', email: 'analyst@example.com', email_verified: true },
    targetPath: `workspaces/${'x'.repeat(200)}`,
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 3: isValidId() enforces <= 128 chars and ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 'DD-12',
    collection: 'workspaces',
    operation: 'update',
    auth: { uid: 'analyst-1', email: 'analyst@example.com', email_verified: true },
    targetPath: 'workspaces/iplacex-edu',
    payload: { ownerUid: 'someone-else', updatedAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    mitigatingPillar: 'Pillar 2/4.12/4.13: ownerUid immutable and updatedAt == request.time enforced',
  },
];
