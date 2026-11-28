const DATABASE_NAME = 'gestaoharas-local';
const DATABASE_VERSION = 1;
const PHOTO_STORE = 'horsePhotos';

export const MAX_HORSE_PHOTO_INPUT_BYTES = 10 * 1024 * 1024;
export const MAX_LOCAL_HORSE_PHOTO_BYTES = 1024 * 1024;

const MAX_IMAGE_DIMENSION = 1440;
const MAX_SOURCE_PIXELS = 40_000_000;
const JPEG_QUALITIES = [0.82, 0.72, 0.62, 0.52, 0.42];
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface LocalHorsePhotoRecord {
  key: string;
  harasId: string;
  horseId: string;
  image: Blob;
}

let databasePromise: Promise<IDBDatabase> | null = null;

export function getHorsePhotoFileError(file: Pick<File, 'size' | 'type'>): string | null {
  if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
    return 'Escolha uma imagem JPG, PNG ou WebP.';
  }
  if (file.size > MAX_HORSE_PHOTO_INPUT_BYTES) {
    return 'A imagem original deve ter no máximo 10 MB.';
  }
  return null;
}

export function getLocalHorsePhotoErrorMessage(error: unknown): string {
  const errorName =
    error && typeof error === 'object' && 'name' in error ? String(error.name) : '';
  if (errorName === 'QuotaExceededError') {
    return 'Não há espaço local suficiente neste navegador. Libere espaço ou escolha uma imagem menor.';
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Não foi possível salvar a foto neste dispositivo.';
}

export async function compressHorsePhoto(file: File): Promise<Blob> {
  const validationError = getHorsePhotoFileError(file);
  if (validationError) throw new Error(validationError);
  if (typeof createImageBitmap !== 'function') {
    throw new Error('Este navegador não oferece suporte à compressão local de imagens.');
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Não foi possível abrir esta imagem. Escolha outro arquivo.');
  }

  try {
    if (
      bitmap.width <= 0 ||
      bitmap.height <= 0 ||
      bitmap.width * bitmap.height > MAX_SOURCE_PIXELS
    ) {
      throw new Error('A imagem tem dimensões muito grandes para ser processada neste dispositivo.');
    }

    let scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height));
    for (const quality of JPEG_QUALITIES) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Não foi possível processar a imagem neste navegador.');

      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const compressed = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Não foi possível comprimir a imagem selecionada.'));
          },
          'image/jpeg',
          quality
        );
      });

      if (compressed.size <= MAX_LOCAL_HORSE_PHOTO_BYTES) return compressed;
      scale *= 0.82;
    }

    throw new Error('Não foi possível reduzir a imagem para o limite local de 1 MB.');
  } finally {
    bitmap.close();
  }
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('Este navegador não oferece armazenamento local de fotos.'));
  }
  if (databasePromise) return databasePromise;

  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(PHOTO_STORE)) {
        database.createObjectStore(PHOTO_STORE, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        databasePromise = null;
      };
      resolve(database);
    };
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir o armazenamento local.'));
    request.onblocked = () => reject(new Error('Feche outras abas do aplicativo e tente novamente.'));
  }).catch((error: unknown) => {
    databasePromise = null;
    throw error;
  });

  return databasePromise;
}

function photoKey(harasId: string, horseId: string): string {
  return `${encodeURIComponent(harasId)}:${encodeURIComponent(horseId)}`;
}

export async function saveLocalHorsePhoto(harasId: string, horseId: string, image: Blob): Promise<void> {
  if (image.size > MAX_LOCAL_HORSE_PHOTO_BYTES) {
    throw new Error('A foto comprimida excede o limite local de 1 MB.');
  }

  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PHOTO_STORE, 'readwrite');
    const record: LocalHorsePhotoRecord = {
      key: photoKey(harasId, horseId),
      harasId,
      horseId,
      image,
    };
    transaction.objectStore(PHOTO_STORE).put(record);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Não foi possível salvar a foto local.'));
    transaction.onabort = () => reject(transaction.error || new Error('O armazenamento local recusou a foto.'));
  });
}

export async function getLocalHorsePhotoBlobs(
  harasId: string,
  horseIds: string[]
): Promise<Map<string, Blob>> {
  if (horseIds.length === 0) return new Map();
  const database = await openDatabase();

  return new Promise<Map<string, Blob>>((resolve, reject) => {
    const transaction = database.transaction(PHOTO_STORE, 'readonly');
    const photos = new Map<string, Blob>();
    for (const horseId of new Set(horseIds)) {
      const request = transaction.objectStore(PHOTO_STORE).get(photoKey(harasId, horseId));
      request.onsuccess = () => {
        const record = request.result as LocalHorsePhotoRecord | undefined;
        if (record?.image instanceof Blob) photos.set(horseId, record.image);
      };
    }
    transaction.oncomplete = () => resolve(photos);
    transaction.onerror = () => reject(transaction.error || new Error('Não foi possível carregar as fotos locais.'));
    transaction.onabort = () => reject(transaction.error || new Error('A leitura das fotos locais foi cancelada.'));
  });
}

export async function deleteLocalHorsePhoto(harasId: string, horseId: string): Promise<void> {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(PHOTO_STORE, 'readwrite');
    transaction.objectStore(PHOTO_STORE).delete(photoKey(harasId, horseId));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Não foi possível remover a foto local.'));
    transaction.onabort = () => reject(transaction.error || new Error('A remoção da foto local foi cancelada.'));
  });
}
