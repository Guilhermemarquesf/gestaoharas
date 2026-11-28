import assert from 'node:assert/strict';
import test from 'node:test';
import { createHorseSalePdf, shareHorseSalePdf } from './pdfExport';
import type { Haras, Horse } from '../types';

const sampleHaras: Haras = {
  id: 'haras_1',
  name: 'Haras Teste',
  location: 'MG',
  ownerId: 'owner_1',
  memberUids: ['owner_1'],
  fixedCostPerHorse: 1000,
};

const sampleHorse: Horse = {
  id: 'horse_1',
  harasId: 'haras_1',
  ownerId: 'owner_1',
  sharedWithUids: ['owner_1'],
  name: 'Relampago',
  breed: 'Mangalarga Marchador',
  sex: 'Garanhão',
  category: 'Venda',
  status: 'Ativo',
  photoUrl: 'https://example.com/old-photo.jpg',
  forSale: true,
  salePrice: 50000,
};

// Minimal valid 1x1 JPEG bytes
const TINY_JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
  0x00, 0x03, 0x02, 0x02, 0x03, 0x02, 0x02, 0x03, 0x03, 0x03, 0x03, 0x04,
  0x03, 0x03, 0x04, 0x05, 0x08, 0x05, 0x05, 0x04, 0x04, 0x05, 0x0a, 0x07,
  0x07, 0x06, 0x08, 0x0c, 0x0a, 0x0c, 0x0c, 0x0b, 0x0a, 0x0b, 0x0b, 0x0d,
  0x0e, 0x12, 0x10, 0x0d, 0x0e, 0x11, 0x0e, 0x0b, 0x0b, 0x10, 0x16, 0x10,
  0x11, 0x13, 0x14, 0x15, 0x15, 0x15, 0x0c, 0x0f, 0x17, 0x18, 0x16, 0x14,
  0x18, 0x12, 0x14, 0x15, 0x14, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
  0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x09, 0xff, 0xc4, 0x00, 0x14, 0x10, 0x01, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
  0xd2, 0xcf, 0x20, 0xff, 0xd9,
]);

test('createHorseSalePdf embeds the updated photoBlob instead of stale horse.photoUrl', async () => {
  const updatedPhotoBlob = new Blob([TINY_JPEG_BYTES], { type: 'image/jpeg' });
  const originalFileReader = globalThis.FileReader;

  class MockFileReader {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(blob: Blob) {
      void blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:image/jpeg;base64,${b64}`;
        this.onload?.();
      });
    }
  }

  Object.defineProperty(globalThis, 'FileReader', {
    configurable: true,
    value: MockFileReader,
  });

  try {
    const { blob, fileName } = await createHorseSalePdf(sampleHorse, sampleHaras, [], [], {
      photoBlob: updatedPhotoBlob,
    });
    assert.equal(fileName, 'Ficha_Relampago.pdf');
    assert.ok(blob.size > 0);
    const pdfText = Buffer.from(await blob.arrayBuffer()).toString('latin1');
    assert.match(pdfText, /\/Subtype \/Image/);
  } finally {
    Object.defineProperty(globalThis, 'FileReader', {
      configurable: true,
      value: originalFileReader,
    });
  }
});

test('shareHorseSalePdf shares the generated PDF file via Web Share API when supported', async () => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let sharedFiles: File[] = [];

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      canShare: (data: ShareData) => Boolean(data.files && data.files.length > 0),
      share: async (data: ShareData) => {
        sharedFiles = data.files || [];
      },
    },
  });

  try {
    const outcome = await shareHorseSalePdf(sampleHorse, sampleHaras, [], []);
    assert.equal(outcome, 'shared');
    assert.equal(sharedFiles.length, 1);
    assert.equal(sharedFiles[0].name, 'Ficha_Relampago.pdf');
    assert.equal(sharedFiles[0].type, 'application/pdf');
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('createHorseSalePdf fetches updated remote photoUrl with cache-busting and reload policy', async () => {
  const originalFetch = globalThis.fetch;
  const originalFileReader = globalThis.FileReader;
  const fetchCalls: Array<{ url: string; cache?: RequestCache }> = [];

  class MockFileReader {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(blob: Blob) {
      void blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:image/jpeg;base64,${b64}`;
        this.onload?.();
      });
    }
  }

  Object.defineProperty(globalThis, 'FileReader', {
    configurable: true,
    value: MockFileReader,
  });

  Object.defineProperty(globalThis, 'fetch', {
    configurable: true,
    value: async (input: string | URL | Request, init?: RequestInit) => {
      fetchCalls.push({ url: String(input), cache: init?.cache });
      return new Response(TINY_JPEG_BYTES, {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg' },
      });
    },
  });

  try {
    const updatedUrl = 'https://cdn.example.com/horses/new-photo.jpg';
    const { blob } = await createHorseSalePdf(sampleHorse, sampleHaras, [], [], {
      photoUrl: updatedUrl,
    });
    assert.equal(fetchCalls.length, 1);
    assert.match(fetchCalls[0].url, /^https:\/\/cdn\.example\.com\/horses\/new-photo\.jpg\?_imgv=\d+$/);
    assert.equal(fetchCalls[0].cache, 'reload');

    const pdfText = Buffer.from(await blob.arrayBuffer()).toString('latin1');
    assert.match(pdfText, /\/Subtype \/Image/);
  } finally {
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      value: originalFetch,
    });
    Object.defineProperty(globalThis, 'FileReader', {
      configurable: true,
      value: originalFileReader,
    });
  }
});
