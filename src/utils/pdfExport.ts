import { jsPDF } from 'jspdf';
import type {
  FinancialTransaction,
  Haras,
  HealthRecord,
  Horse,
} from '../types';
import { withImageCacheBuster } from './whatsapp';

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val);
}

interface LoadedPdfImage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface HorseSalePdfOptions {
  photoBlob?: Blob | null;
  photoUrl?: string;
  cacheBust?: boolean;
}

function drawSourceToJpeg(
  source: CanvasImageSource,
  width: number,
  height: number
): LoadedPdfImage | null {
  try {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.85),
      width: canvas.width,
      height: canvas.height,
    };
  } catch {
    return null;
  }
}

async function blobToDataUrl(blob: Blob): Promise<string | null> {
  if (typeof FileReader !== 'undefined') {
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  }
  return null;
}

async function loadBlobAsPdfImage(blob: Blob): Promise<LoadedPdfImage | null> {
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(blob);
      const rendered = drawSourceToJpeg(bitmap, bitmap.width, bitmap.height);
      if (rendered) return rendered;
    } catch {
      // fall through to object URL / FileReader fallback
    } finally {
      bitmap?.close?.();
    }
  }

  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Image !== 'undefined') {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const loaded = await loadImageElementAsPdfImage(objectUrl);
      if (loaded) return loaded;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  if (blob.type === 'image/jpeg' || blob.type === 'image/jpg') {
    const dataUrl = await blobToDataUrl(blob);
    if (dataUrl) {
      return { dataUrl, width: 4, height: 3 };
    }
  }

  return null;
}

function loadImageElementAsPdfImage(url: string): Promise<LoadedPdfImage | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);

  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(url)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      const rendered = drawSourceToJpeg(
        img,
        img.naturalWidth || img.width || 4,
        img.naturalHeight || img.height || 3
      );
      if (rendered) {
        resolve(rendered);
        return;
      }
      if (/^data:image\/jpe?g/i.test(url)) {
        resolve({
          dataUrl: url,
          width: img.naturalWidth || img.width || 4,
          height: img.naturalHeight || img.height || 3,
        });
        return;
      }
      resolve(null);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function fetchRemoteUrlAsBlob(url: string): Promise<Blob | null> {
  if (typeof fetch !== 'function' || !/^https?:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url, { cache: 'reload', mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

async function loadUrlAsPdfImage(
  url: string,
  cacheBust = true
): Promise<LoadedPdfImage | null> {
  const isHttp = /^https?:\/\//i.test(url);
  const bustedUrl = isHttp && cacheBust ? withImageCacheBuster(url) : url;

  if (isHttp) {
    const remoteBlob =
      (await fetchRemoteUrlAsBlob(bustedUrl)) ??
      (bustedUrl !== url ? await fetchRemoteUrlAsBlob(url) : null);
    if (remoteBlob) {
      const loadedFromBlob = await loadBlobAsPdfImage(remoteBlob);
      if (loadedFromBlob) return loadedFromBlob;
    }
  }

  const fromBustedImg = await loadImageElementAsPdfImage(bustedUrl);
  if (fromBustedImg) return fromBustedImg;

  if (bustedUrl !== url) {
    return loadImageElementAsPdfImage(url);
  }

  return null;
}

async function resolveHorsePdfImage(
  horse: Horse,
  options?: HorseSalePdfOptions
): Promise<LoadedPdfImage | null> {
  if (options?.photoBlob) {
    const fromBlob = await loadBlobAsPdfImage(options.photoBlob);
    if (fromBlob) return fromBlob;
  }

  const cacheBust = options?.cacheBust ?? true;
  const candidateUrls = [options?.photoUrl, horse.photoUrl].filter(
    (value, idx, arr): value is string => Boolean(value) && arr.indexOf(value) === idx
  );

  for (const url of candidateUrls) {
    const fromUrl = await loadUrlAsPdfImage(url, cacheBust);
    if (fromUrl) return fromUrl;
  }

  return null;
}

export async function createHorseSalePdf(
  horse: Horse,
  haras: Haras,
  offspring: Horse[],
  healthRecords: HealthRecord[],
  options?: HorseSalePdfOptions
): Promise<{ doc: jsPDF; blob: Blob; fileName: string }> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Header band
  doc.setFillColor(27, 67, 50);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(212, 163, 115);
  doc.setFontSize(10);
  doc.text(haras.name.toUpperCase(), 14, 12);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(`FICHA OFICIAL DO ANIMAL · ${horse.name}`, 14, 22);
  doc.setFontSize(9);
  doc.text(`${haras.location || 'Gestão Equestre Profissional'}`, 14, 28);

  const y = 40;
  const loadedImage = await resolveHorsePdfImage(horse, options);

  if (loadedImage) {
    const boxW = 76;
    const boxH = 57;
    const imgW = Math.max(1, loadedImage.width);
    const imgH = Math.max(1, loadedImage.height);
    const scale = Math.min(boxW / imgW, boxH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const drawX = 14 + (boxW - drawW) / 2;
    const drawY = y + (boxH - drawH) / 2;
    doc.addImage(loadedImage.dataUrl, 'JPEG', drawX, drawY, drawW, drawH);
  }

  // Identification block
  const xInfo = loadedImage ? 96 : 14;
  doc.setTextColor(20, 32, 27);
  doc.setFontSize(12);
  doc.text('Identificação & Registro', xInfo, y + 5);
  doc.setFontSize(9.5);
  doc.setTextColor(65, 75, 70);
  const details = [
    `Raça: ${horse.breed}`,
    `Registro: ${horse.registryNumber || 'Em andamento'}`,
    horse.breeder ? `Criador: ${horse.breeder}` : null,
    `Chip Eletrônico: ${horse.chip || 'Não informado'}`,
    `Sexo: ${horse.sex} · Pelagem: ${horse.coat || '—'}`,
    `Nascimento: ${horse.birthDate || '—'}`,
    `Categoria: ${horse.category} · Status: ${horse.status}`,
    `Alojamento: ${horse.stall || 'Piquete'}`,
    horse.forSale && horse.salePrice
      ? `Valor Comercial: ${formatCurrency(horse.salePrice)}`
      : 'Plantel Permanente',
  ].filter((line): line is string => Boolean(line));

  details.forEach((line, idx) => {
    doc.text(line, xInfo, y + 12 + idx * 5.6);
  });

  let nextY = 108;

  // Genealogy box
  doc.setDrawColor(212, 163, 115);
  doc.setFillColor(248, 249, 250);
  doc.roundedRect(14, nextY, 182, 42, 2, 2, 'FD');
  doc.setTextColor(27, 67, 50);
  doc.setFontSize(11);
  doc.text('Árvore Genealógica (3 Gerações)', 18, nextY + 7);
  doc.setFontSize(9);
  doc.setTextColor(40, 50, 45);
  doc.text(`Pai: ${horse.sireName || 'Não registrado'}`, 18, nextY + 15);
  doc.text(`  Avô Paterno: ${horse.paternalGrandsire || '—'}`, 18, nextY + 21);
  doc.text(`  Avó Paterna: ${horse.paternalGranddam || '—'}`, 18, nextY + 27);
  doc.text(`Mãe: ${horse.damName || 'Não registrada'}`, 108, nextY + 15);
  doc.text(`  Avô Materno: ${horse.maternalGrandsire || '—'}`, 108, nextY + 21);
  doc.text(`  Avó Materna: ${horse.maternalGranddam || '—'}`, 108, nextY + 27);
  doc.text(`Progênie Registrada no Haras: ${offspring.length} filho(s)`, 18, nextY + 36);

  nextY += 50;

  // Awards
  doc.setTextColor(27, 67, 50);
  doc.setFontSize(11);
  doc.text('Premiações e Títulos', 14, nextY);
  nextY += 6;
  doc.setFontSize(9);
  doc.setTextColor(50, 60, 55);
  if (horse.awards && horse.awards.length > 0) {
    horse.awards.forEach((award) => {
      doc.text(`• ${award}`, 16, nextY);
      nextY += 5.5;
    });
  } else {
    doc.text('• Sem títulos cadastrados até o momento.', 16, nextY);
    nextY += 6;
  }

  nextY += 4;
  // Health summary
  doc.setTextColor(27, 67, 50);
  doc.setFontSize(11);
  doc.text('Histórico Sanitário Recente', 14, nextY);
  nextY += 6;
  doc.setFontSize(8.5);
  doc.setTextColor(50, 60, 55);
  const horseHealth = healthRecords.filter((h) => h.horseId === horse.id).slice(0, 6);
  if (horseHealth.length === 0) {
    doc.text('Nenhum procedimento registrado.', 16, nextY);
  } else {
    horseHealth.forEach((rec) => {
      doc.text(
        `• ${rec.eventDate} | ${rec.category}: ${rec.title} (${rec.status})`,
        16,
        nextY
      );
      nextY += 5;
    });
  }

  if (horse.notes) {
    nextY += 6;
    doc.setTextColor(27, 67, 50);
    doc.setFontSize(10.5);
    doc.text('Observações Técnicas', 14, nextY);
    nextY += 5;
    doc.setTextColor(60, 70, 65);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(horse.notes, 180);
    doc.text(lines, 14, nextY);
  }

  doc.setFontSize(8);
  doc.setTextColor(130, 135, 132);
  doc.text(
    `Emitido via EquiGestor Haras · ${new Date().toLocaleDateString('pt-BR')}`,
    14,
    286
  );

  const fileName = `Ficha_${horse.name.replace(/\s+/g, '_')}.pdf`;
  const blob = doc.output('blob');
  return { doc, blob, fileName };
}

export async function exportHorseSalePdf(
  horse: Horse,
  haras: Haras,
  offspring: Horse[],
  healthRecords: HealthRecord[],
  options?: HorseSalePdfOptions
): Promise<string> {
  const { doc, fileName } = await createHorseSalePdf(
    horse,
    haras,
    offspring,
    healthRecords,
    options
  );
  doc.save(fileName);
  return fileName;
}

export async function shareHorseSalePdf(
  horse: Horse,
  haras: Haras,
  offspring: Horse[],
  healthRecords: HealthRecord[],
  options?: HorseSalePdfOptions
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const { doc, blob, fileName } = await createHorseSalePdf(
    horse,
    haras,
    offspring,
    healthRecords,
    options
  );

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], fileName, { type: 'application/pdf' });
    const canShareFile =
      typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] });
    if (canShareFile) {
      try {
        await navigator.share({
          files: [file],
          title: `Ficha Comercial · ${horse.name}`,
          text: `${haras.name} — Ficha Oficial de ${horse.name}`,
        });
        return 'shared';
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return 'cancelled';
        }
      }
    }
  }

  doc.save(fileName);
  return 'downloaded';
}

export function exportFinancialPdf(
  haras: Haras,
  transactions: FinancialTransaction[],
  horses: Horse[]
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(27, 67, 50);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(`Relatório Financeiro & Centro de Custos · ${haras.name}`, 14, 16);

  const receitas = transactions
    .filter((t) => t.txType === 'Receita')
    .reduce((acc, t) => acc + t.amount, 0);
  const despesas = transactions
    .filter((t) => t.txType === 'Despesa')
    .reduce((acc, t) => acc + t.amount, 0);

  let y = 36;
  doc.setTextColor(20, 32, 27);
  doc.setFontSize(11);
  doc.text(
    `Receitas: ${formatCurrency(receitas)}   |   Despesas: ${formatCurrency(despesas)}   |   Saldo: ${formatCurrency(receitas - despesas)}`,
    14,
    y
  );

  y += 10;
  doc.setFontSize(10.5);
  doc.setTextColor(27, 67, 50);
  doc.text('Custo Mensal Estimado por Animal (Rateio Fixo + Direto)', 14, y);
  y += 6;
  doc.setFontSize(8.5);
  doc.setTextColor(45, 55, 50);
  horses
    .filter((h) => h.status === 'Ativo')
    .forEach((h) => {
      const direct = transactions
        .filter((t) => t.txType === 'Despesa' && t.horseId === h.id)
        .reduce((s, t) => s + t.amount, 0);
      const total = haras.fixedCostPerHorse + direct;
      doc.text(
        `• ${h.name} (${h.stall || 'Piquete'}): Fixo ${formatCurrency(haras.fixedCostPerHorse)} + Direto ${formatCurrency(direct)} = ${formatCurrency(total)}`,
        16,
        y
      );
      y += 5;
    });

  y += 8;
  doc.setFontSize(10.5);
  doc.setTextColor(27, 67, 50);
  doc.text('Lançamentos Recentes', 14, y);
  y += 6;
  doc.setFontSize(8.5);
  doc.setTextColor(45, 55, 50);
  transactions.slice(0, 22).forEach((t) => {
    if (y > 278) {
      doc.addPage();
      y = 20;
    }
    doc.text(
      `${t.dueDate} | ${t.txType.toUpperCase()} | ${t.description.slice(0, 52)} | ${formatCurrency(t.amount)} (${t.paid ? 'Pago' : 'Em aberto'})`,
      14,
      y
    );
    y += 5;
  });

  doc.save(`Financeiro_${haras.name.replace(/\s+/g, '_')}.pdf`);
}

export function exportHealthPdf(haras: Haras, healthRecords: HealthRecord[]) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(27, 67, 50);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(`Relatório Sanitário & Bem-Estar · ${haras.name}`, 14, 16);

  let y = 36;
  doc.setFontSize(9);
  doc.setTextColor(40, 50, 45);
  healthRecords.forEach((r) => {
    if (y > 276) {
      doc.addPage();
      y = 20;
    }
    doc.text(
      `• [${r.status}] ${r.horseName} — ${r.category}: ${r.title} | Data: ${r.eventDate} | Próx: ${r.nextDueDate || '—'}`,
      14,
      y
    );
    y += 6;
  });

  doc.save(`Sanidade_${haras.name.replace(/\s+/g, '_')}.pdf`);
}

export function exportHealth7DaysPdf(haras: Haras, recentRecords: HealthRecord[]) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(27, 67, 50);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(212, 163, 115);
  doc.setFontSize(9.5);
  doc.text(haras.name.toUpperCase(), 14, 10);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text('Relatório Consolidado de Sanidade — Últimos 7 Dias', 14, 20);

  const totalCost = recentRecords.reduce((acc, r) => acc + (r.cost || 0), 0);
  const uniqueHorses = new Set(recentRecords.map((r) => r.horseId || r.horseName)).size;

  let y = 38;
  doc.setTextColor(20, 32, 27);
  doc.setFontSize(10);
  doc.text(
    `Tratamentos: ${recentRecords.length}   |   Animais Atendidos: ${uniqueHorses}   |   Investimento: ${formatCurrency(totalCost)}`,
    14,
    y
  );

  y += 10;
  doc.setFontSize(9);
  doc.setTextColor(45, 55, 50);
  if (recentRecords.length === 0) {
    doc.text('Nenhum tratamento registrado nos últimos 7 dias.', 14, y);
  } else {
    recentRecords.forEach((r) => {
      if (y > 276) {
        doc.addPage();
        y = 20;
      }
      doc.text(
        `• ${r.eventDate} | ${r.horseName} — ${r.category}: ${r.title} (${r.professionalName || 'Equipe'}) | ${r.cost ? formatCurrency(r.cost) : '—'}`,
        14,
        y
      );
      y += 6;
    });
  }

  doc.save(`Sanidade_7Dias_${haras.name.replace(/\s+/g, '_')}.pdf`);
}
