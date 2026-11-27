/**
 * Firestore Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Documented verification matrix matching security_spec.md and DRAFT_firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  guardTriggered: string;
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Haras',
    targetPath: '/haras/haras_test_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'isValidHaras -> keys().hasOnly(...)',
    payload: {
      name: 'Haras Teste',
      ownerId: 'userA',
      memberUids: ['userA'],
      fixedCostPerHorse: 1200,
      isSuperAdmin: true,
    },
  },
  {
    id: 2,
    name: 'Owner Spoofing on Horse Creation',
    targetPath: '/haras/haras_test_1/horses/horse_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'isHarasMemberOrOwner(harasId, incoming().ownerId)',
    payload: {
      harasId: 'haras_test_1',
      ownerId: 'victimUserB',
      sharedWithUids: ['victimUserB'],
      name: 'Troia',
      breed: 'Mangalarga Marchador',
      sex: 'Égua',
      category: 'Matriz',
      status: 'Ativo',
    },
  },
  {
    id: 3,
    name: 'ID Poisoning with Invalid Characters',
    targetPath: '/haras/invalid id with spaces!/horses/horse_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'isValidId(harasId)',
    payload: { name: 'Poison' },
  },
  {
    id: 4,
    name: 'Unverified Email Write Attempt',
    targetPath: '/haras/haras_test_1/horses/horse_2',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'isVerified() -> request.auth.token.email_verified == true',
    payload: { name: 'Unverified' },
  },
  {
    id: 5,
    name: 'Cross-Tenant List Scraping',
    targetPath: '/haras/haras_other/horses',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'resource.data.ownerId == request.auth.uid || request.auth.uid in resource.data.sharedWithUids',
    payload: {},
  },
  {
    id: 6,
    name: 'PII Leak on Users Collection',
    targetPath: '/users/userB',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'request.auth.uid == userId',
    payload: {},
  },
  {
    id: 7,
    name: 'Immutable OwnerId Tampering',
    targetPath: '/haras/haras_test_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'incoming().ownerId == existing().ownerId && affectedKeys().hasOnly(...)',
    payload: { ownerId: 'attackerUid' },
  },
  {
    id: 8,
    name: 'Role Escalation by Non-Owner Member',
    targetPath: '/haras/haras_test_1/members/tratadorUid',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'existing().ownerId == request.auth.uid',
    payload: { role: 'Proprietario' },
  },
  {
    id: 9,
    name: 'Oversized Notes String DoW',
    targetPath: '/haras/haras_test_1/horses/horse_3',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'isValidString(data.notes, 0, 1000)',
    payload: { notes: 'x'.repeat(5000) },
  },
  {
    id: 10,
    name: 'Member Array Overflow',
    targetPath: '/haras/haras_test_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'isValidUidList(data.memberUids) -> size() <= 25',
    payload: { memberUids: Array.from({ length: 30 }, (_, i) => `u_${i}`) },
  },
  {
    id: 11,
    name: 'Client Timestamp Forgery',
    targetPath: '/haras/haras_test_1/finance/tx_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'incoming().createdAt == request.time',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 12,
    name: 'Type Poisoning on Update',
    targetPath: '/haras/haras_test_1/horses/horse_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    guardTriggered: 'isValidHorse(incoming()) -> data.salePrice is number',
    payload: { salePrice: 'cem mil reais' },
  },
];
