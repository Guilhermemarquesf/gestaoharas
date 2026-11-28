import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Plus,
  FileDown,
  CheckCircle2,
  Trash2,
  X,
  MessageCircle,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { ScenarioSimulator } from '../components/ScenarioSimulator';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import { sendFinanceWhatsApp } from '../utils/whatsapp';
import { exportFinancialPdf } from '../utils/pdfExport';

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

interface FinanceiroViewProps {
  initialExpenseCategory?: string | null;
  onConsumeInitialExpenseCategory?: () => void;
}

export const FinanceiroView: React.FC<FinanceiroViewProps> = ({
  initialExpenseCategory,
  onConsumeInitialExpenseCategory,
}) => {
  const { finance, horses, activeHaras, saveFinance, deleteFinance, notify, uiMode } = useHaras();

  const [tab, setTab] = useState<'fluxo' | 'custos' | 'simulador'>('fluxo');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (initialExpenseCategory) {
      setTab('fluxo');
      setCategoryFilter(initialExpenseCategory);
      onConsumeInitialExpenseCategory?.();
    }
  }, [initialExpenseCategory, onConsumeInitialExpenseCategory]);

  const [txType, setTxType] = useState<'Receita' | 'Despesa'>('Despesa');
  const [category, setCategory] = useState('Veterinária & Exames');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paid, setPaid] = useState(true);
  const [horseId, setHorseId] = useState('');
  const [installmentInfo, setInstallmentInfo] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [saving, setSaving] = useState(false);

  const totals = useMemo(() => {
    const receitas = finance
      .filter((t) => t.txType === 'Receita')
      .reduce((acc, t) => acc + t.amount, 0);
    const despesas = finance
      .filter((t) => t.txType === 'Despesa')
      .reduce((acc, t) => acc + t.amount, 0);
    const abertoPagar = finance
      .filter((t) => t.txType === 'Despesa' && !t.paid)
      .reduce((acc, t) => acc + t.amount, 0);
    return { receitas, despesas, saldo: receitas - despesas, abertoPagar };
  }, [finance]);

  const costCenterRows = useMemo(() => {
    return horses
      .filter((h) => h.status === 'Ativo')
      .map((horse) => {
        const directExpense = finance
          .filter((t) => t.txType === 'Despesa' && t.horseId === horse.id)
          .reduce((acc, t) => acc + t.amount, 0);
        const directRevenue = finance
          .filter((t) => t.txType === 'Receita' && t.horseId === horse.id)
          .reduce((acc, t) => acc + t.amount, 0);
        const monthlyTotal = activeHaras.fixedCostPerHorse + directExpense;
        const estimatedAnnual = monthlyTotal * 12;
        const projectedNetProfit =
          horse.salePrice !== undefined ? horse.salePrice - estimatedAnnual + directRevenue : null;

        return {
          horse,
          fixed: activeHaras.fixedCostPerHorse,
          directExpense,
          monthlyTotal,
          projectedNetProfit,
        };
      });
  }, [horses, finance, activeHaras.fixedCostPerHorse]);

  const chartData = useMemo(() => {
    const byCat: Record<string, { category: string; receitas: number; despesas: number }> = {};
    finance.forEach((t) => {
      if (!byCat[t.category]) {
        byCat[t.category] = { category: t.category, receitas: 0, despesas: 0 };
      }
      if (t.txType === 'Receita') byCat[t.category].receitas += t.amount;
      else byCat[t.category].despesas += t.amount;
    });
    return Object.values(byCat);
  }, [finance]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const matchedHorse = horses.find((h) => h.id === horseId);
      await saveFinance({
        txType,
        category: category.trim(),
        description: description.trim(),
        amount: Number(amount) || 0,
        dueDate,
        paid,
        horseId: matchedHorse?.id,
        horseName: matchedHorse?.name,
        installmentInfo: installmentInfo.trim() || undefined,
        counterparty: counterparty.trim() || undefined,
      });
      setModalOpen(false);
      setDescription('');
      setAmount('');
      setInstallmentInfo('');
      setCounterparty('');
      notify('Lançamento financeiro salvo.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Dinheiro do Haras & Custo por Cavalo
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Entradas, saídas, contas para pagar e quanto custa cada cavalo (fluxo de caixa e centro de custos)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportFinancialPdf(activeHaras, finance, horses);
              notify('Relatório financeiro PDF gerado.');
            }}
            className="min-h-[42px] px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            <span>Exportar PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="min-h-[42px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Lançamento</span>
          </button>
        </div>
      </div>

      {/* Humanized KPI Strip with subtle technical subtitles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-4">
          <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
            Dinheiro que entrou
          </p>
          <p className="text-[11px] text-neutral-400">Receitas totais</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#1B4332] dark:text-emerald-400">
            {formatBRL(totals.receitas)}
          </p>
        </div>
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-4">
          <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
            Contas e gastos
          </p>
          <p className="text-[11px] text-neutral-400">Despesas totais</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
            {formatBRL(totals.despesas)}
          </p>
        </div>
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-4">
          <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
            O que sobrou no bolso
          </p>
          <p className="text-[11px] text-neutral-400">Fluxo de caixa líquido</p>
          <p
            className={`mt-1.5 text-2xl font-bold tabular-nums ${
              totals.saldo >= 0
                ? 'text-[#1B4332] dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatBRL(totals.saldo)}
          </p>
        </div>
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-4">
          <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
            Contas para pagar
          </p>
          <p className="text-[11px] text-neutral-400">Passivo circulante em aberto</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {formatBRL(totals.abertoPagar)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 w-fit max-w-full overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setTab('fluxo')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            tab === 'fluxo'
              ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          Entradas e Saídas (Caixa)
        </button>
        <button
          type="button"
          onClick={() => setTab('custos')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            tab === 'custos'
              ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          Quanto Custa Cada Cavalo
        </button>
        <button
          type="button"
          onClick={() => setTab('simulador')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            tab === 'simulador'
              ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          Simulador de Cenários
        </button>
      </div>

      {tab === 'fluxo' ? (
        <div className="space-y-6 min-w-0">
          {uiMode === 'complete' && chartData.length > 0 && (
            <div className="min-w-0 overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5">
              <h2 className="text-sm font-bold mb-1">Para onde vai o dinheiro</h2>
              <p className="text-[11px] text-neutral-400 mb-4">Distribuição por categoria</p>
              <div className="h-[220px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => formatBRL(Number(val ?? 0))} />
                    <Bar dataKey="receitas" name="Entrou" fill="#1B4332" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="despesas" name="Saiu" fill="#D4A373" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] divide-y divide-neutral-100 dark:divide-neutral-800">
            {categoryFilter && (
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-neutral-50/70 dark:bg-[#0D1411]">
                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  Filtrando despesas da categoria:{' '}
                  <strong className="text-[#1B4332] dark:text-[#D4A373]">
                    {categoryFilter}
                  </strong>
                </p>
                <button
                  type="button"
                  onClick={() => setCategoryFilter(null)}
                  className="min-h-[30px] px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
                >
                  Limpar filtro
                </button>
              </div>
            )}
            {(() => {
              const filteredTx = finance.filter(
                (tx) =>
                  !categoryFilter ||
                  (tx.txType === 'Despesa' && tx.category === categoryFilter)
              );
              if (filteredTx.length === 0) {
                return (
                  <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    Nenhum lançamento financeiro registrado ainda. Clique em &ldquo;Novo Lançamento&rdquo; para começar.
                  </div>
                );
              }
              return filteredTx.map((tx) => (
              <div
                key={tx.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                    <span
                      className={`font-semibold ${
                        tx.txType === 'Receita'
                          ? 'text-[#1B4332] dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {tx.txType === 'Receita' ? 'Entrou' : 'Saiu'}
                    </span>
                    <span>·</span>
                    <span>{tx.category}</span>
                    <span>·</span>
                    <span className="font-mono-num">Venc. {tx.dueDate}</span>
                    {tx.horseName && (
                      <>
                        <span>·</span>
                        <span>Cavalo: {tx.horseName}</span>
                      </>
                    )}
                    {tx.installmentInfo && (
                      <>
                        <span>·</span>
                        <span>Parcela {tx.installmentInfo}</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-bold">{tx.description}</p>
                  {tx.counterparty && (
                    <p className="text-xs text-neutral-500">{tx.counterparty}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span
                    className={`text-sm font-bold font-mono-num mr-1 ${
                      tx.txType === 'Receita'
                        ? 'text-[#1B4332] dark:text-emerald-400'
                        : 'text-neutral-900 dark:text-neutral-100'
                    }`}
                  >
                    {tx.txType === 'Receita' ? '+' : '-'} {formatBRL(tx.amount)}
                  </span>

                  <button
                    type="button"
                    onClick={() => sendFinanceWhatsApp(activeHaras.name, tx)}
                    title="Enviar cobrança ou recibo no WhatsApp"
                    className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600/25 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await saveFinance({ ...tx, paid: !tx.paid });
                        notify(tx.paid ? 'Lançamento reaberto.' : 'Lançamento marcado como pago.');
                      } catch (err) {
                        notify(parseFriendlyFirestoreError(err), 'error');
                      }
                    }}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                      tx.paid
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{tx.paid ? 'Pago' : 'Dar baixa'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await deleteFinance(tx.id);
                        notify('Lançamento removido.');
                      } catch (err) {
                        notify(parseFriendlyFirestoreError(err), 'error');
                      }
                    }}
                    aria-label="Excluir lançamento"
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ));
            })()}
          </div>

          {/* Interactive What-If Scenario Simulator preview CTA */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300">
              Quer testar o impacto de reajustes nas mensalidades ou economia nos gastos fixos no fim do ano?
            </p>
            <button
              type="button"
              onClick={() => setTab('simulador')}
              className="min-h-[38px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold whitespace-nowrap self-start sm:self-auto"
            >
              Abrir Simulador de Cenários
            </button>
          </div>
        </div>
      ) : tab === 'custos' ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                  <th className="py-3.5 px-4 font-semibold">Cavalo</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Custo da Baia/Mês</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Gastos Extras</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Custo Total/Mês</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Sobra Est. na Venda</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {costCenterRows.map((row) => (
                  <tr key={row.horse.id} className="hover:bg-neutral-50 dark:hover:bg-white/5">
                    <td className="py-3.5 px-4">
                      <p className="font-bold">{row.horse.name}</p>
                      <p className="text-xs text-neutral-500">{row.horse.stall || 'Piquete'}</p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num">
                      {formatBRL(row.fixed)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num">
                      {formatBRL(row.directExpense)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-bold">
                      {formatBRL(row.monthlyTotal)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#1B4332] dark:text-[#D4A373]">
                      {row.projectedNetProfit !== null ? formatBRL(row.projectedNetProfit) : 'Plantel'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <ScenarioSimulator />
      )}

      {/* Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Novo Lançamento Financeiro</h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5 text-neutral-500" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tipo</label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as 'Receita' | 'Despesa')}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Despesa">Despesa</option>
                    <option value="Receita">Receita</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Categoria *</label>
                  <input
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Descrição *</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Valor (R$) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Vencimento *</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Vincular a Animal (Centro de Custo)</label>
                  <select
                    value={horseId}
                    onChange={(e) => setHorseId(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="">Geral do Haras</option>
                    {horses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Parcela (opcional)</label>
                  <input
                    type="text"
                    value={installmentInfo}
                    onChange={(e) => setInstallmentInfo(e.target.value)}
                    placeholder="Ex: 1/6"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-semibold mb-1">Fornecedor / Cliente</label>
                  <input
                    type="text"
                    value={counterparty}
                    onChange={(e) => setCounterparty(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <label className="inline-flex items-center gap-2 pt-4 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paid}
                    onChange={(e) => setPaid(e.target.checked)}
                  />
                  <span>Já liquidado / pago</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold disabled:opacity-60"
                >
                  {saving ? 'Salvando...' : 'Salvar Lançamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
