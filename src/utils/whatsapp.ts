import type {
  FinancialTransaction,
  HealthRecord,
  HealthReminder,
  Horse,
  InventoryItem,
} from '../types';

export function getWhatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function openWhatsAppText(text: string): void {
  const url = getWhatsAppUrl(text);
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

export function withImageCacheBuster(url?: string, cacheKey: string | number = Date.now()): string {
  const trimmed = url?.trim();
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    parsed.searchParams.set('_imgv', String(cacheKey));
    return parsed.toString();
  } catch {
    const separator = trimmed.includes('?') ? '&' : '?';
    return `${trimmed}${separator}_imgv=${encodeURIComponent(String(cacheKey))}`;
  }
}

export function buildHorseWhatsAppText(
  harasName: string,
  horse: Horse,
  photoUrlOverride?: string,
  cacheKey: string | number = Date.now()
): string {
  const rawPhotoUrl = (photoUrlOverride ?? horse.photoUrl)?.trim() || '';
  const shareablePhotoUrl = /^https?:\/\//i.test(rawPhotoUrl)
    ? withImageCacheBuster(rawPhotoUrl, cacheKey)
    : '';

  return [
    `*${harasName} — Ficha Comercial*`,
    `Cavalo: *${horse.name}*`,
    `Raça: ${horse.breed} · Sexo: ${horse.sex}`,
    horse.registryNumber ? `Registro: ${horse.registryNumber}` : '',
    horse.coat ? `Pelagem: ${horse.coat}` : '',
    horse.sireName || horse.damName
      ? `Genealogia: ${horse.sireName || '—'} x ${horse.damName || '—'}`
      : '',
    horse.awards && horse.awards.length > 0
      ? `Premiações: ${horse.awards.slice(0, 2).join('; ')}`
      : '',
    horse.forSale && horse.salePrice
      ? `Investimento: ${formatBRL(horse.salePrice)}`
      : '',
    horse.notes ? `Obs: ${horse.notes}` : '',
    shareablePhotoUrl ? `Foto atualizada: ${shareablePhotoUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function sendHorseWhatsApp(
  harasName: string,
  horse: Horse,
  photoUrlOverride?: string,
  cacheKey?: string | number
): void {
  openWhatsAppText(buildHorseWhatsAppText(harasName, horse, photoUrlOverride, cacheKey));
}

export function buildFinanceWhatsAppText(harasName: string, tx: FinancialTransaction): string {
  const isIncome = tx.txType === 'Receita';
  const contact = tx.counterparty ? `Olá, ${tx.counterparty}! ` : 'Olá! ';
  const statusLine = tx.paid
    ? isIncome
      ? 'Confirmamos o recebimento referente a:'
      : 'Segue confirmação do pagamento referente a:'
    : isIncome
      ? 'Lembrete amigável sobre o pagamento previsto:'
      : 'Solicitamos confirmação/boleto para pagamento de:';

  return [
    `${contact}Mensagem enviada pelo *${harasName}*.`,
    statusLine,
    `• *Descrição:* ${tx.description}`,
    tx.horseName ? `• *Animal:* ${tx.horseName}` : '',
    tx.installmentInfo ? `• *Parcela:* ${tx.installmentInfo}` : '',
    `• *Valor:* ${formatBRL(tx.amount)}`,
    `• *Vencimento:* ${tx.dueDate}`,
    `• *Situação:* ${tx.paid ? 'Pago / Quitado' : 'Em aberto'}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function sendFinanceWhatsApp(harasName: string, tx: FinancialTransaction): void {
  openWhatsAppText(buildFinanceWhatsAppText(harasName, tx));
}

export function buildInventoryRestockWhatsAppText(harasName: string, item: InventoryItem): string {
  const suggestedOrder = Math.max(1, item.minQuantity * 2 - item.quantity);
  return [
    `Olá${item.supplier ? `, ${item.supplier}` : ''}! Aqui é do *${harasName}*.`,
    `Gostaria de solicitar cotação / reposição do item abaixo:`,
    `• *Produto:* ${item.name} (${item.category})`,
    `• *Quantidade sugerida:* ${suggestedOrder} ${item.unit}`,
    `• *Estoque atual no haras:* ${item.quantity} ${item.unit}`,
    `Pode me confirmar valor e prazo de entrega?`,
  ].join('\n');
}

export function sendInventoryRestockWhatsApp(harasName: string, item: InventoryItem): void {
  openWhatsAppText(buildInventoryRestockWhatsAppText(harasName, item));
}

export function buildHealthWhatsAppText(harasName: string, rec: HealthRecord): string {
  return [
    `Olá${rec.professionalName ? `, ${rec.professionalName}` : ''}! Contato do *${harasName}*.`,
    `Precisamos alinhar o atendimento sanitário abaixo:`,
    `• *Animal:* ${rec.horseName}`,
    `• *Procedimento:* ${rec.title} (${rec.category})`,
    `• *Previsão / Retorno:* ${rec.nextDueDate || rec.eventDate}`,
    `• *Status atual:* ${rec.status}`,
    rec.notes ? `• *Observação:* ${rec.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function sendHealthWhatsApp(harasName: string, rec: HealthRecord): void {
  openWhatsAppText(buildHealthWhatsAppText(harasName, rec));
}

export function buildReminderWhatsAppText(harasName: string, rem: HealthReminder): string {
  return [
    `*${harasName} — Lembrete de Saúde Animal*`,
    `• *Tarefa:* ${rem.title} (${rem.category})`,
    `• *Abrangência:* ${rem.horseName}`,
    `• *Data prevista:* ${rem.nextTriggerDate} às ${rem.notifyTime}`,
    `• *Frequência:* ${rem.frequencyLabel}`,
    rem.notes ? `• *Obs:* ${rem.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function sendReminderWhatsApp(harasName: string, rem: HealthReminder): void {
  openWhatsAppText(buildReminderWhatsAppText(harasName, rem));
}
