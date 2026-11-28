import assert from 'node:assert/strict';
import test from 'node:test';
import { buildHorseWhatsAppText, withImageCacheBuster } from './whatsapp';
import type { Horse } from '../types';

const baseHorse: Horse = {
  id: 'horse_1',
  harasId: 'haras_1',
  ownerId: 'owner_1',
  sharedWithUids: ['owner_1'],
  name: 'Imperador da Serra',
  breed: 'Mangalarga Marchador',
  sex: 'Garanhão',
  category: 'Venda',
  status: 'Ativo',
  photoUrl: 'https://cdn.example.com/horses/imperador.jpg',
  forSale: true,
  salePrice: 85000,
};

test('withImageCacheBuster appends _imgv parameter to HTTP/HTTPS URLs and preserves non-HTTP URLs', () => {
  assert.equal(
    withImageCacheBuster('https://cdn.example.com/foto.jpg', 12345),
    'https://cdn.example.com/foto.jpg?_imgv=12345'
  );
  assert.equal(
    withImageCacheBuster('https://cdn.example.com/foto.jpg?token=abc&_imgv=old', 999),
    'https://cdn.example.com/foto.jpg?token=abc&_imgv=999'
  );
  assert.equal(withImageCacheBuster('data:image/jpeg;base64,abc', 123), 'data:image/jpeg;base64,abc');
  assert.equal(withImageCacheBuster('blob:https://app.test/123', 123), 'blob:https://app.test/123');
});

test('buildHorseWhatsAppText prioritizes updated photoUrlOverride with cache buster and omits blob URLs', () => {
  const updatedText = buildHorseWhatsAppText(
    'Haras Modelo',
    baseHorse,
    'https://firebasestorage.googleapis.com/v0/b/app/o/nova-foto.jpg?alt=media',
    777
  );

  assert.match(
    updatedText,
    /Foto atualizada: https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/app\/o\/nova-foto\.jpg\?alt=media&_imgv=777/
  );
  assert.doesNotMatch(updatedText, /imperador\.jpg/);

  const blobText = buildHorseWhatsAppText(
    'Haras Modelo',
    { ...baseHorse, photoUrl: 'blob:https://app.test/local-only' },
    undefined,
    777
  );
  assert.doesNotMatch(blobText, /Foto atualizada:/);
});
