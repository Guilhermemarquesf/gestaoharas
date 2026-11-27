import { jsPDF } from 'jspdf';
import type {
  FinancialTransaction,
  Haras,
  HealthRecord,
  Horse,
} from '../types';

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val);
}

function loadImageAsDataUrl(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function exportHorseSalePdf(
  horse: Horse,
  haras: Haras,
  offspring: Horse[],
  healthRecords: HealthRecord[]
) {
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

  let y = 40;

  if (horse.photoUrl) {
    const dataUrl = await loadImageAsDataUrl(horse.photoUrl);
    if (dataUrl) {
      doc.addImage(dataUrl, 'JPEG', 14, y, 76, 57);
    }
  }

  // Identification block
  const xInfo = horse.photoUrl ? 96 : 14;
  doc.setTextColor(20, 32, 27);
  doc.setFontSize(12);
  doc.text('Identificação & Registro', xInfo, y + 5);
  doc.setFontSize(9.5);
  doc.setTextColor(65, 75, 70);
  const details = [
    `Raça: ${horse.breed}`,
    `Registro: ${horse.registryNumber || 'Em andamento'}`,
    `Chip Eletrônico: ${horse.chip || 'Não informado'}`,
    `Sexo: ${horse.sex} · Pelagem: ${horse.coat || '—'}`,
    `Nascimento: ${horse.birthDate || '—'}`,
    `Categoria: ${horse.category} · Status: ${horse.status}`,
    `Alojamento: ${horse.stall || 'Piquete'}`,
    horse.forSale && horse.salePrice
      ? `Valor Comercial: ${formatCurrency(horse.salePrice)}`
      : 'Plantel Permanente',
  ];
  details.forEach((line, idx) => {
    doc.text(line, xInfo, y + 12 + idx * 6);
  });

  y = 108;

  // Genealogy box
  doc.setDrawColor(212, 163, 115);
  doc.setFillColor(248, 249, 250);
  doc.roundedRect(14, y, 182, 42, 2, 2, 'FD');
  doc.setTextColor(27, 67, 50);
  doc.setFontSize(11);
  doc.text('Árvore Genealógica (3 Gerações)', 18, y + 7);
  doc.setFontSize(9);
  doc.setTextColor(40, 50, 45);
  doc.text(`Pai: ${horse.sireName || 'Não registrado'}`, 18, y + 15);
  doc.text(`  Avô Paterno: ${horse.paternalGrandsire || '—'}`, 18, y + 21);
  doc.text(`  Avó Paterna: ${horse.paternalGranddam || '—'}`, 18, y + 27);
  doc.text(`Mãe: ${horse.damName || 'Não registrada'}`, 108, y + 15);
  doc.text(`  Avô Materno: ${horse.maternalGrandsire || '—'}`, 108, y + 21);
  doc.text(`  Avó Materna: ${horse.maternalGranddam || '—'}`, 108, y + 27);
  doc.text(`Progênie Registrada no Haras: ${offspring.length} filho(s)`, 18, y + 36);

  y += 50;

  // Awards
  doc.setTextColor(27, 67, 50);
  doc.setFontSize(11);
  doc.text('Premiações e Títulos', 14, y);
  y += 6;
  doc.setFontSize(9);
  doc.setTextColor(50, 60, 55);
  if (horse.awards && horse.awards.length > 0) {
    horse.awards.forEach((award) => {
      doc.text(`• ${award}`, 16, y);
      y += 5.5;
    });
  } else {
    doc.text('• Sem títulos cadastrados até o momento.', 16, y);
    y += 6;
  }

  y += 4;
  // Health summary
  doc.setTextColor(27, 67, 50);
  doc.setFontSize(11);
  doc.text('Histórico Sanitário Recente', 14, y);
  y += 6;
  doc.setFontSize(8.5);
  doc.setTextColor(50, 60, 55);
  const horseHealth = healthRecords.filter((h) => h.horseId === horse.id).slice(0, 6);
  if (horseHealth.length === 0) {
    doc.text('Nenhum procedimento registrado.', 16, y);
  } else {
    horseHealth.forEach((rec) => {
      doc.text(
        `• ${rec.eventDate} | ${rec.category}: ${rec.title} (${rec.status})`,
        16,
        y
      );
      y += 5;
    });
  }

  if (horse.notes) {
    y += 6;
    doc.setTextColor(27, 67, 50);
    doc.setFontSize(10.5);
    doc.text('Observações Técnicas', 14, y);
    y += 5;
    doc.setTextColor(60, 70, 65);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(horse.notes, 180);
    doc.text(lines, 14, y);
  }

  doc.setFontSize(8);
  doc.setTextColor(130, 135, 132);
  doc.text(
    `Emitido via EquiGestor Haras · ${new Date().toLocaleDateString('pt-BR')}`,
    14,
    286
  );

  doc.save(`Ficha_${horse.name.replace(/\s+/g, '_')}.pdf`);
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

