import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { doc, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';

const projectId = 'demo-gestaoharas';
const harasId = 'haras_storage_test';
const bucketUrl = `gs://${projectId}.appspot.com`;
const maxFileSize = 5 * 1024 * 1024;
const seedTimestamp = Timestamp.fromDate(new Date('2026-01-01T00:00:00.000Z'));

let testEnv: RulesTestEnvironment | undefined;

function getTestEnv(): RulesTestEnvironment {
  assert.ok(testEnv, 'Storage rules test environment was not initialized');
  return testEnv;
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8'),
    },
    storage: {
      rules: readFileSync(new URL('./storage.rules', import.meta.url), 'utf8'),
    },
  });

  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'haras', harasId), {
      name: 'Haras de Storage',
      ownerId: 'ownerUser',
      memberUids: ['ownerUser', 'memberUser'],
      fixedCostPerHorse: 0,
      createdAt: seedTimestamp,
      updatedAt: seedTimestamp,
    });
  });
});

after(async () => {
  await testEnv?.cleanup();
});

test('a current Haras member can upload and read an image and a PDF', async () => {
  const storage = getTestEnv()
    .authenticatedContext('memberUser', { email_verified: true })
    .storage(bucketUrl);
  const imagePath = `haras/${harasId}/documents/horse-photo-test.png`;
  const pdfPath = `haras/${harasId}/documents/registration.pdf`;

  await assertSucceeds(
    storage.ref(imagePath).put(new Blob(['image bytes']), { contentType: 'image/png' })
      .then(() => undefined),
  );
  await assertSucceeds(storage.ref(imagePath).getMetadata());
  await assertSucceeds(
    storage.ref(pdfPath).put(new Blob(['pdf bytes']), { contentType: 'application/pdf' })
      .then(() => undefined),
  );
});

test('Storage rejects unsupported MIME types and files larger than 5 MB', async () => {
  const storage = getTestEnv()
    .authenticatedContext('memberUser', { email_verified: true })
    .storage(bucketUrl);

  await assertFails(
    storage.ref(`haras/${harasId}/documents/not-an-image.txt`).put(
      new Blob(['plain text']),
      { contentType: 'text/plain' },
    ).then(() => undefined),
  );
  await assertFails(
    storage.ref(`haras/${harasId}/documents/oversized.png`).put(
      new Blob([new Uint8Array(maxFileSize + 1)]),
      { contentType: 'image/png' },
    ).then(() => undefined),
  );
});

test('unrelated and unauthenticated users cannot upload or read Haras files', async () => {
  const memberStorage = getTestEnv()
    .authenticatedContext('memberUser', { email_verified: true })
    .storage(bucketUrl);
  const outsiderStorage = getTestEnv().authenticatedContext('outsiderUser').storage(bucketUrl);
  const unauthenticatedStorage = getTestEnv().unauthenticatedContext().storage(bucketUrl);
  const unverifiedStorage = getTestEnv()
    .authenticatedContext('memberUser', { email_verified: false })
    .storage(bucketUrl);
  const filePath = `haras/${harasId}/documents/private.png`;

  await assertSucceeds(
    memberStorage.ref(filePath).put(new Blob(['image bytes']), { contentType: 'image/png' })
      .then(() => undefined),
  );
  await assertFails(
    outsiderStorage.ref(filePath).getMetadata(),
  );
  await assertFails(
    outsiderStorage.ref(`haras/${harasId}/documents/outsider.png`).put(
      new Blob(['image bytes']),
      { contentType: 'image/png' },
    ).then(() => undefined),
  );
  await assertFails(
    unverifiedStorage.ref(`haras/${harasId}/documents/unverified.png`).put(
      new Blob(['image bytes']),
      { contentType: 'image/png' },
    ).then(() => undefined),
  );
  await assertFails(
    unauthenticatedStorage.ref(filePath).getMetadata(),
  );
});

test('a removed Haras member loses access to existing files', async () => {
  const memberStorage = getTestEnv()
    .authenticatedContext('memberUser', { email_verified: true })
    .storage(bucketUrl);
  const filePath = `haras/${harasId}/documents/removed-member.png`;

  await assertSucceeds(
    memberStorage.ref(filePath).put(new Blob(['image bytes']), { contentType: 'image/png' })
      .then(() => undefined),
  );
  await getTestEnv().withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), 'haras', harasId), {
      memberUids: ['ownerUser'],
    });
  });

  await assertFails(memberStorage.ref(filePath).getMetadata());
});
