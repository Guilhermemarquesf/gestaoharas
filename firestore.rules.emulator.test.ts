import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';

const projectId = 'demo-gestaoharas';
const harasId = 'haras_test_1';
const seedTimestamp = Timestamp.fromDate(new Date('2026-01-01T00:00:00.000Z'));

let testEnv: RulesTestEnvironment | undefined;

function getTestEnv(): RulesTestEnvironment {
  assert.ok(testEnv, 'Firestore rules test environment was not initialized');
  return testEnv;
}

function trainingRecord(sharedWithUids: string[]) {
  return {
    harasId,
    ownerId: 'ownerUser',
    sharedWithUids,
    horseId: 'horse_1',
    horseName: 'Troia',
    kind: 'Prova / Exposição',
    title: 'Exposição Regional',
    eventDate: '2026-11-27',
    createdAt: seedTimestamp,
    updatedAt: seedTimestamp,
  };
}

function inviteRecord(
  role = 'Tratador',
  expiresAt = Timestamp.fromDate(new Date('2030-01-01T00:00:00.000Z')),
) {
  return {
    harasId,
    ownerId: 'ownerUser',
    role,
    createdBy: 'ownerUser',
    createdAt: seedTimestamp,
    expiresAt,
  };
}

async function seedInvite(code: string, role = 'Tratador', expiresAt?: Timestamp) {
  await getTestEnv().withSecurityRulesDisabled(async (context) => {
    await setDoc(
      doc(context.firestore(), 'teamInvites', code),
      inviteRecord(role, expiresAt),
    );
  });
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8'),
    },
  });

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'haras', harasId), {
      name: 'Haras Teste',
      ownerId: 'ownerUser',
      memberUids: ['ownerUser', 'memberUser', 'anotherMember'],
      fixedCostPerHorse: 0,
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    });
    await setDoc(doc(db, 'haras', harasId, 'horses', 'horse_member_edit'), {
      harasId,
      ownerId: 'ownerUser',
      sharedWithUids: ['ownerUser', 'memberUser'],
      name: 'Troia',
      breed: 'Mangalarga Marchador',
      sex: 'Égua',
      category: 'Matriz',
      status: 'Ativo',
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    });
    await setDoc(doc(db, 'haras', harasId, 'horses', 'horse_member_update'), {
      harasId,
      ownerId: 'ownerUser',
      sharedWithUids: ['ownerUser', 'memberUser'],
      name: 'Estrela',
      breed: 'Mangalarga Marchador',
      sex: 'Égua',
      category: 'Matriz',
      status: 'Ativo',
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    });
    await setDoc(doc(db, 'haras', harasId, 'horses', 'horse_owner_edit'), {
      harasId,
      ownerId: 'ownerUser',
      sharedWithUids: ['ownerUser'],
      name: 'Lua',
      breed: 'Mangalarga Marchador',
      sex: 'Égua',
      category: 'Matriz',
      status: 'Ativo',
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    });
    await setDoc(
      doc(db, 'haras', harasId, 'training', 'shared_record'),
      trainingRecord(['ownerUser', 'memberUser']),
    );
    await setDoc(
      doc(db, 'haras', harasId, 'training', 'legacy_stale_share'),
      trainingRecord(['ownerUser', 'formerMember']),
    );
  });
});

after(async () => {
  await testEnv?.cleanup();
});

test('a Haras member can create a record shared with current members', async () => {
  const db = getTestEnv()
    .authenticatedContext('ownerUser', { email_verified: true })
    .firestore();
  const record = {
    ...trainingRecord(['ownerUser', 'memberUser']),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await assertSucceeds(setDoc(doc(db, 'haras', harasId, 'training', 'valid_create'), record));
});

test('a record cannot be created with a UID outside the Haras', async () => {
  const db = getTestEnv()
    .authenticatedContext('ownerUser', { email_verified: true })
    .firestore();
  const record = {
    ...trainingRecord(['ownerUser', 'outsiderUser']),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await assertFails(setDoc(doc(db, 'haras', harasId, 'training', 'external_share'), record));
});

test('competition details can be saved with the table fields', async () => {
  const db = getTestEnv()
    .authenticatedContext('ownerUser', { email_verified: true })
    .firestore();
  const record = {
    ...trainingRecord(['ownerUser', 'memberUser']),
    periodStart: '2026-11-27',
    periodEnd: '2026-11-29',
    city: 'Campinas',
    state: 'SP',
    placement: '1º lugar',
    march: 'Picada',
    judgeCount: 3,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await assertSucceeds(setDoc(doc(db, 'haras', harasId, 'training', 'competition_details'), record));
});

test('competition rules reject a non-integer judge count', async () => {
  const db = getTestEnv()
    .authenticatedContext('ownerUser', { email_verified: true })
    .firestore();
  const record = {
    ...trainingRecord(['ownerUser']),
    judgeCount: 1.5,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await assertFails(setDoc(doc(db, 'haras', harasId, 'training', 'invalid_judge_count'), record));
});

test('an ordinary member cannot change a horse sharing list', async () => {
  const db = getTestEnv()
    .authenticatedContext('memberUser', { email_verified: true })
    .firestore();

  await assertFails(
    updateDoc(doc(db, 'haras', harasId, 'horses', 'horse_member_edit'), {
      sharedWithUids: ['ownerUser', 'anotherMember'],
      updatedAt: serverTimestamp(),
    }),
  );
});

test('a member can update a shared horse without changing its sharing list', async () => {
  const db = getTestEnv()
    .authenticatedContext('memberUser', { email_verified: true })
    .firestore();

  await assertSucceeds(
    updateDoc(doc(db, 'haras', harasId, 'horses', 'horse_member_update'), {
      name: 'Estrela Atualizada',
      updatedAt: serverTimestamp(),
    }),
  );
});

test('standard horse profile fields can be created and updated', async () => {
  const db = getTestEnv()
    .authenticatedContext('ownerUser', { email_verified: true })
    .firestore();
  const horseRef = doc(db, 'haras', harasId, 'horses', 'standard_profile');

  await assertSucceeds(
    setDoc(horseRef, {
      harasId,
      ownerId: 'ownerUser',
      sharedWithUids: ['ownerUser', 'memberUser'],
      name: 'Amuleto',
      breeder: 'Criador Exemplo',
      horseOwner: 'Proprietário Exemplo',
      book: 'Livro A',
      registryNumber: '12345',
      breed: 'Mangalarga Marchador',
      chip: '987654321',
      coat: 'Tordilho',
      exam: 'Apto',
      alive: true,
      blocked: false,
      sex: 'Garanhão',
      birthDate: '2020-01-01',
      category: 'Reprodutor',
      status: 'Ativo',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );
  await assertSucceeds(
    updateDoc(horseRef, {
      breeder: 'Criador Atualizado',
      horseOwner: 'Novo Proprietário',
      book: 'Livro B',
      exam: 'Apto',
      alive: false,
      blocked: true,
      status: 'Falecido',
      updatedAt: serverTimestamp(),
    }),
  );

  const savedHorse = await assertSucceeds(getDoc(horseRef));
  assert.equal(savedHorse.data()?.breeder, 'Criador Atualizado');
  assert.equal(savedHorse.data()?.horseOwner, 'Novo Proprietário');
  assert.equal(savedHorse.data()?.book, 'Livro B');
  assert.equal(savedHorse.data()?.alive, false);
  assert.equal(savedHorse.data()?.blocked, true);
});

test('horse profile flags reject non-boolean values', async () => {
  const db = getTestEnv()
    .authenticatedContext('ownerUser', { email_verified: true })
    .firestore();

  await assertFails(
    setDoc(doc(db, 'haras', harasId, 'horses', 'invalid_profile_flags'), {
      harasId,
      ownerId: 'ownerUser',
      sharedWithUids: ['ownerUser'],
      name: 'Amuleto',
      breed: 'Mangalarga Marchador',
      sex: 'Garanhão',
      category: 'Reprodutor',
      status: 'Ativo',
      alive: 'sim',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );
});

test('invite codes cannot be enumerated', async () => {
  const db = getTestEnv().authenticatedContext('ownerUser').firestore();

  await assertFails(getDocs(collection(db, 'teamInvites')));
});

test('only the Haras owner can create a scoped invite with an allowed role', async () => {
  const ownerDb = getTestEnv()
    .authenticatedContext('ownerUser', { email_verified: true })
    .firestore();
  const memberDb = getTestEnv()
    .authenticatedContext('memberUser', { email_verified: true })
    .firestore();
  const ownerInvite = doc(ownerDb, 'teamInvites', 'owner_invite_code');
  const memberInvite = doc(memberDb, 'teamInvites', 'member_invite_code');

  await assertSucceeds(setDoc(ownerInvite, {
    ...inviteRecord(),
    createdAt: serverTimestamp(),
  }));
  await assertFails(setDoc(memberInvite, {
    ...inviteRecord(),
    ownerId: 'memberUser',
    createdBy: 'memberUser',
    createdAt: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(ownerDb, 'teamInvites', 'owner_role_invite'), {
    ...inviteRecord('Proprietario'),
    createdAt: serverTimestamp(),
  }));
});

test('an invite can be redeemed once while adding its member atomically', async () => {
  const code = 'valid_invite_code';
  await seedInvite(code);
  const db = getTestEnv()
    .authenticatedContext('inviteeUser', { email_verified: true })
    .firestore();
  const batch = writeBatch(db);

  batch.update(doc(db, 'haras', harasId), {
    memberUids: ['ownerUser', 'memberUser', 'anotherMember', 'inviteeUser'],
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'haras', harasId, 'members', 'inviteeUser'), {
    uid: 'inviteeUser',
    harasId,
    ownerId: 'ownerUser',
    displayName: 'Novo membro',
    email: 'novo@example.com',
    role: 'Tratador',
    status: 'active',
    inviteCode: code,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'teamInvites', code), { usedAt: serverTimestamp() });

  await assertSucceeds(batch.commit());
  await assertFails(
    updateDoc(doc(db, 'teamInvites', code), { usedAt: serverTimestamp() }),
  );
});

test('a member cannot be created without a matching valid invite', async () => {
  const db = getTestEnv()
    .authenticatedContext('uninvitedUser', { email_verified: true })
    .firestore();

  await assertFails(
    setDoc(doc(db, 'haras', harasId, 'members', 'uninvitedUser'), {
      uid: 'uninvitedUser',
      harasId,
      ownerId: 'ownerUser',
      displayName: 'Sem convite',
      email: 'sem-convite@example.com',
      role: 'Proprietario',
      status: 'active',
      inviteCode: 'not-a-real-invite',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );
});

test('the owner can grant access to another current member', async () => {
  const ownerDb = getTestEnv()
    .authenticatedContext('ownerUser', { email_verified: true })
    .firestore();
  const memberDb = getTestEnv()
    .authenticatedContext('anotherMember', { email_verified: true })
    .firestore();

  await assertSucceeds(
    updateDoc(doc(ownerDb, 'haras', harasId, 'horses', 'horse_owner_edit'), {
      sharedWithUids: ['ownerUser', 'anotherMember'],
      updatedAt: serverTimestamp(),
    }),
  );
  await assertSucceeds(getDoc(doc(memberDb, 'haras', harasId, 'horses', 'horse_owner_edit')));
});

test('a removed member cannot directly read a stale shared record', async () => {
  const db = getTestEnv().authenticatedContext('formerMember').firestore();

  await assertFails(getDoc(doc(db, 'haras', harasId, 'training', 'legacy_stale_share')));
});

test('a member can list shared records, but a removed member cannot', async () => {
  const memberDb = getTestEnv()
    .authenticatedContext('memberUser')
    .firestore();
  const formerMemberDb = getTestEnv()
    .authenticatedContext('formerMember')
    .firestore();
  const memberQuery = query(
    collection(memberDb, 'haras', harasId, 'training'),
    where('sharedWithUids', 'array-contains', 'memberUser'),
  );
  const formerMemberQuery = query(
    collection(formerMemberDb, 'haras', harasId, 'training'),
    where('sharedWithUids', 'array-contains', 'formerMember'),
  );

  await assertSucceeds(getDocs(memberQuery));
  await assertFails(getDocs(formerMemberQuery));
});

test('member deletion and membership revocation must be atomic', async () => {
  await getTestEnv().withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'haras', harasId, 'members', 'memberUser'), {
      uid: 'memberUser',
      harasId,
      ownerId: 'ownerUser',
      displayName: 'Membro',
      email: 'membro@example.com',
      role: 'Tratador',
      status: 'active',
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    });
  });

  const ownerDb = getTestEnv()
    .authenticatedContext('ownerUser', { email_verified: true })
    .firestore();
  const memberDb = getTestEnv().authenticatedContext('memberUser').firestore();
  const ownerMemberRef = doc(ownerDb, 'haras', harasId, 'members', 'memberUser');

  await assertFails(deleteDoc(ownerMemberRef));

  const batch = writeBatch(ownerDb);
  batch.update(doc(ownerDb, 'haras', harasId), {
    memberUids: ['ownerUser', 'anotherMember'],
    updatedAt: serverTimestamp(),
  });
  batch.delete(ownerMemberRef);
  await assertSucceeds(batch.commit());

  const savedHaras = await assertSucceeds(getDoc(doc(ownerDb, 'haras', harasId)));
  assert.deepEqual(savedHaras.data()?.memberUids, ['ownerUser', 'anotherMember']);
  await assertFails(getDoc(doc(memberDb, 'haras', harasId, 'training', 'shared_record')));
});
