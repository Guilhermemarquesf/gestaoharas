import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compressHorsePhoto,
  deleteLocalHorsePhoto,
  getHorsePhotoFileError,
  getLocalHorsePhotoBlobs,
  getLocalHorsePhotoErrorMessage,
  MAX_HORSE_PHOTO_INPUT_BYTES,
  MAX_LOCAL_HORSE_PHOTO_BYTES,
  saveLocalHorsePhoto,
} from './localHorsePhotos';

test('accepts supported image types within the input size limit', () => {
  assert.equal(getHorsePhotoFileError({ type: 'image/jpeg', size: MAX_HORSE_PHOTO_INPUT_BYTES }), null);
  assert.match(
    getHorsePhotoFileError({ type: 'image/svg+xml', size: 100 }) || '',
    /JPG, PNG ou WebP/
  );
  assert.match(
    getHorsePhotoFileError({ type: 'image/png', size: MAX_HORSE_PHOTO_INPUT_BYTES + 1 }) || '',
    /10 MB/
  );
});

test('compresses an image to the local dimensions and size budget', async () => {
  const originalBitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  let closed = false;
  const dimensions: number[][] = [];
  let compressionAttempt = 0;
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ fillStyle: '', fillRect: () => {}, drawImage: () => {} }),
    toBlob: (callback: BlobCallback) => {
      dimensions.push([canvas.width, canvas.height]);
      const image =
        compressionAttempt++ < 2
          ? new Blob([new Uint8Array(MAX_LOCAL_HORSE_PHOTO_BYTES + 1)], { type: 'image/jpeg' })
          : new Blob(['compressed'], { type: 'image/jpeg' });
      callback(image);
    },
  };

  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: async () => ({
      width: 3000,
      height: 2000,
      close: () => {
        closed = true;
      },
    }),
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => canvas },
  });

  try {
    const file = new File(['original'], 'horse.jpg', { type: 'image/jpeg' });
    const compressed = await compressHorsePhoto(file);
    assert.equal(compressed.type, 'image/jpeg');
    assert.ok(compressed.size <= MAX_LOCAL_HORSE_PHOTO_BYTES);
    assert.deepEqual(dimensions[0], [1440, 960]);
    assert.equal(dimensions.length, 3);
    assert.ok(dimensions[2][0] < dimensions[0][0]);
    assert.equal(closed, true);
  } finally {
    if (originalBitmap) Object.defineProperty(globalThis, 'createImageBitmap', originalBitmap);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('stores, reads, scopes, and removes local horse photos', async () => {
  const image = new Blob(['local horse photo'], { type: 'image/jpeg' });
  await saveLocalHorsePhoto('haras-local-test', 'horse-local-test', image);

  const photos = await getLocalHorsePhotoBlobs('haras-local-test', [
    'horse-local-test',
    'missing-horse',
  ]);
  assert.equal(await photos.get('horse-local-test')?.text(), 'local horse photo');
  assert.equal(photos.has('missing-horse'), false);

  const otherHarasPhotos = await getLocalHorsePhotoBlobs('another-haras', ['horse-local-test']);
  assert.equal(otherHarasPhotos.size, 0);

  await deleteLocalHorsePhoto('haras-local-test', 'horse-local-test');
  const afterDelete = await getLocalHorsePhotoBlobs('haras-local-test', ['horse-local-test']);
  assert.equal(afterDelete.size, 0);
});

test('rejects local photos over the compressed size limit', async () => {
  const oversizedImage = new Blob([new Uint8Array(MAX_LOCAL_HORSE_PHOTO_BYTES + 1)]);
  await assert.rejects(
    saveLocalHorsePhoto('haras-local-test', 'oversized-horse', oversizedImage),
    /limite local de 1 MB/
  );
});

test('explains browser storage quota errors', () => {
  const quotaError = new Error('quota');
  quotaError.name = 'QuotaExceededError';
  assert.match(getLocalHorsePhotoErrorMessage(quotaError), /Libere espaço/);
});
