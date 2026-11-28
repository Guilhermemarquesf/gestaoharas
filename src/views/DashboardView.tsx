import React, { useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts';
import {
  ArrowUpRight,
  Calendar,
  AlertTriangle,
  HeartHandshake,
  Syringe,
  Wallet,
  Award,
  TrendingUp,
  TrendingDown,
  Wheat,
  Mic,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { ProactiveInsightsCard } from '../components/ProactiveInsightsCard';
import type { AppModuleId } from '../types';

interface DashboardViewProps {
  onNavigate: (module: AppModuleId) => void;
  onOpenSmartEntry?: () => void;
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onOpenSmartEntry,
}) => {
  const { activeHaras, horses, reproduction, health, training, finance, inventory, uiMode } =
    useHaras();

  const stats = useMemo(() => {
    const activeCount = horses.filter((h) => h.status === 'Ativo').length;
    const soldCount = horses.filter((h) => h.status === 'Vendido').length;
    const pregnantCount = reproduction.filter((r) => r.pregnancyStatus === 'Positivo').length;
    const foalingThisMonth = reproduction.filter(
      (r) => r.pregnancyStatus === 'Positivo' && r.expectedFoalingDate
    ).length;

    const healthAlerts = health.filter(
      (h) => h.status === 'Atenção' || h.status === 'Vencido'
    );
    const overdueCount = health.filter((h) => h.status === 'Vencido').length;
    const lowStock = inventory.filter((i) => i.quantity <= i.minQuantity);

    // Feed & hay stock computation
    const feedItems = inventory.filter(
      (i) => i.category === 'Ração' || i.category === 'Volumoso/Feno'
    );
    const primaryFeed = inventory.filter((i) => i.category === 'Ração');
    const feedKgTotal = primaryFeed.reduce((acc, i) => acc + i.quantity, 0);
    const feedMinTotal = primaryFeed.reduce((acc, i) => acc + i.minQuantity, 0);
    const feedDailyTotal = primaryFeed.reduce((acc, i) => acc + (i.dailyConsumption || 0), 0);
    const feedAutonomyDays =
      feedDailyTotal > 0 ? Math.floor(feedKgTotal / feedDailyTotal) : null;
    const totalFeedMin = feedItems.reduce((acc, i) => acc + Math.max(1, i.minQuantity), 0);
    const totalFeedQty = feedItems.reduce((acc, i) => acc + i.quantity, 0);
    const feedStockPct =
      totalFeedMin > 0 ? Math.round((totalFeedQty / totalFeedMin) * 100) : 100;
    const feedLowCount = feedItems.filter((i) => i.quantity <= i.minQuantity).length;

    const revenues = finance
      .filter((f) => f.txType === 'Receita')
      .reduce((acc, f) => acc + f.amount, 0);
    const expenses = finance
      .filter((f) => f.txType === 'Despesa')
      .reduce((acc, f) => acc + f.amount, 0);
    const balance = revenues - expenses;
    const marginPct = revenues > 0 ? Math.round((balance / revenues) * 100) : 0;

    return {
      activeCount,
      soldCount,
      pregnantCount,
      foalingThisMonth,
      healthAlerts,
      overdueCount,
      lowStock,
      feedKgTotal,
      feedMinTotal,
      feedAutonomyDays,
      feedStockPct,
      feedLowCount,
      revenues,
      expenses,
      balance,
      marginPct,
    };
  }, [horses, reproduction, health, finance, inventory]);

  const cashflowChartData = useMemo(() => {
    if (finance.length === 0) return [];
    const byMonth: Record<string, { ym: string; month: string; receitas: number; despesas: number }> = {};
    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    finance.forEach((tx) => {
      const ym = tx.dueDate ? tx.dueDate.slice(0, 7) : '0000-00';
      if (!byMonth[ym]) {
        const mIdx = Number(ym.slice(5, 7)) - 1;
        const label = mIdx >= 0 && mIdx < 12 ? `${monthNames[mIdx]}/${ym.slice(2, 4)}` : ym;
        byMonth[ym] = { ym, month: label, receitas: 0, despesas: 0 };
      }
      if (tx.txType === 'Receita') byMonth[ym].receitas += tx.amount;
      else byMonth[ym].despesas += tx.amount;
    });
    return Object.values(byMonth)
      .sort((a, b) => a.ym.localeCompare(b.ym))
      .slice(-6);
  }, [finance]);

  const herdCategoryData = useMemo(() => {
    const counts: Record<string, number> = {};
    horses
      .filter((h) => h.status === 'Ativo')
      .forEach((h) => {
        counts[h.category] = (counts[h.category] || 0) + 1;
      });
    return Object.entries(counts).map(([name, total]) => ({ name, total }));
  }, [horses]);

  return (
    <div className="space-y-6 min-w-0">
      {/* Header Banner Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 truncate">
            {uiMode === 'simple'
              ? 'Resumo simples do dia a dia'
              : activeHaras.location || 'Painel Operacional do Haras'}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#14201B] dark:text-[#F1F5F3] truncate">
            {activeHaras.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenSmartEntry && (
            <button
              type="button"
              onClick={onOpenSmartEntry}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#1B4332]/30 dark:border-[#D4A373]/40 bg-white dark:bg-[#141F1A] text-[#1B4332] dark:text-[#D4A373] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4" />
              <span>Lançar por Voz / Foto</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('plantel')}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            <span>Ver Cavalos</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Top High-Level KPI Summary Cards with Trend Indicators */}
      <section aria-label="Resumo de Indicadores do Haras" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Horse Count */}
        <button
          type="button"
          onClick={() => onNavigate('plantel')}
          className="text-left min-w-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5 hover:border-[#1B4332]/40 dark:hover:border-[#D4A373]/40 transition-colors"
        >
          <div className="flex items-center justify-between gap-2 text-neutral-500 dark:text-neutral-400">
            <span className="text-xs font-semibold truncate">Cavalos no Haras</span>
            <Award className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373] shrink-0" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="text-3xl font-bold tabular-nums text-[#14201B] dark:text-[#F1F5F3]">
              {horses.length}
            </p>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
              +{stats.activeCount} ativos
            </span>
          </div>
          <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums truncate">
            {stats.soldCount} vendido(s) · {stats.pregnantCount} égua(s) prenhe(s)
          </p>
        </button>

        {/* Card 2: Upcoming Vet Appointments This Week */}
        <button
          type="button"
          onClick={() => onNavigate('sanidade')}
          className="text-left min-w-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5 hover:border-[#1B4332]/40 dark:hover:border-[#D4A373]/40 transition-colors"
        >
          <div className="flex items-center justify-between gap-2 text-neutral-500 dark:text-neutral-400">
            <span className="text-xs font-semibold truncate">Cuidados Vet da Semana</span>
            <Syringe className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="text-3xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {stats.healthAlerts.length}
            </p>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums shrink-0 ${
                stats.healthAlerts.length > 0
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {stats.healthAlerts.length > 0 ? (
                <>
                  <TrendingUp className="w-3.5 h-3.5" />
                  Próx. 7 dias
                </>
              ) : (
                <>
                  <TrendingDown className="w-3.5 h-3.5" />
                  Tudo em dia
                </>
              )}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums truncate">
            {stats.overdueCount > 0
              ? `${stats.overdueCount} atrasado(s) · Vacinas & exames`
              : 'Vacinas, exames e cascos'}
          </p>
        </button>

        {/* Card 3: Current Feed Stock Level */}
        <button
          type="button"
          onClick={() => onNavigate('nutricao')}
          className="text-left min-w-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5 hover:border-[#1B4332]/40 dark:hover:border-[#D4A373]/40 transition-colors"
        >
          <div className="flex items-center justify-between gap-2 text-neutral-500 dark:text-neutral-400">
            <span className="text-xs font-semibold truncate">Ração no Estoque</span>
            <Wheat className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373] shrink-0" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="text-3xl font-bold tabular-nums text-[#14201B] dark:text-[#F1F5F3]">
              {stats.feedKgTotal} <span className="text-base font-semibold text-neutral-500">kg</span>
            </p>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums shrink-0 ${
                stats.feedLowCount > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {stats.feedLowCount > 0 ? (
                <>
                  <TrendingDown className="w-3.5 h-3.5" />
                  {stats.feedLowCount} acabando
                </>
              ) : (
                <>
                  <TrendingUp className="w-3.5 h-3.5" />
                  {stats.feedStockPct}% nível
                </>
              )}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums truncate">
            Mínimo {stats.feedMinTotal} kg
            {stats.feedAutonomyDays !== null ? ` · Dura ${stats.feedAutonomyDays} dia(s)` : ''}
          </p>
        </button>

        {/* Card 4: Humanized Monthly Balance */}
        <button
          type="button"
          onClick={() => onNavigate('financeiro')}
          className="text-left min-w-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5 hover:border-[#1B4332]/40 dark:hover:border-[#D4A373]/40 transition-colors"
        >
          <div className="flex items-center justify-between gap-2 text-neutral-500 dark:text-neutral-400">
            <span className="text-xs font-semibold truncate">O que sobrou no bolso</span>
            <Wallet className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373] shrink-0" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p
              className={`text-2xl sm:text-3xl font-bold tabular-nums truncate ${
                stats.balance >= 0
                  ? 'text-[#1B4332] dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatBRL(stats.balance)}
            </p>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums shrink-0 ${
                stats.balance >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {stats.balance >= 0 ? (
                <TrendingUp className="w-3.5 h-3.5" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5" />
              )}
              {stats.marginPct}%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums truncate">
            Entrou {formatBRL(stats.revenues)} · Saiu {formatBRL(stats.expenses)}
          </p>
        </button>
      </section>

      {/* Proactive Daily Insights Assistant */}
      <ProactiveInsightsCard onNavigate={onNavigate} />

      {/* Secondary Operational Highlight Strip & Charts — shown in Complete mode */}
      {uiMode === 'complete' && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => onNavigate('reproducao')}
              className="text-left min-w-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] px-5 py-4 flex items-center justify-between gap-4 hover:border-[#1B4332]/40 dark:hover:border-[#D4A373]/40 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#1B4332]/10 dark:bg-[#D4A373]/15 flex items-center justify-center shrink-0">
                  <HeartHandshake className="w-5 h-5 text-[#1B4332] dark:text-[#D4A373]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                    Estação de Monta & Maternidade
                  </p>
                  <p className="text-sm font-bold text-[#14201B] dark:text-[#F1F5F3] truncate tabular-nums">
                    {stats.pregnantCount} égua(s) prenhe(s) · {stats.foalingThisMonth} parto(s) em contagem regressiva
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('configuracoes')}
              className="text-left min-w-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] px-5 py-4 flex items-center justify-between gap-4 hover:border-[#1B4332]/40 dark:hover:border-[#D4A373]/40 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#D4A373]/15 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5 text-[#8A5A2B] dark:text-[#D4A373]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                    Custo Fixo por Baia (Rateio Mensal)
                  </p>
                  <p className="text-sm font-bold text-[#14201B] dark:text-[#F1F5F3] truncate tabular-nums">
                    {formatBRL(activeHaras.fixedCostPerHorse)}/mês por animal · {stats.activeCount} animais ativos
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-neutral-400 shrink-0" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 min-w-0 overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="min-w-0">
                  <h2 className="text-base font-bold truncate">Dinheiro que Entrou x Saiu</h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Fluxo de caixa mensal consolidado do haras
                  </p>
                </div>
              </div>
              <div className="h-[240px] w-full min-w-0">
                {cashflowChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center px-4 text-xs text-neutral-500 dark:text-neutral-400">
                    Nenhum lançamento financeiro cadastrado ainda. Registre entradas ou saídas para visualizar o gráfico.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={cashflowChartData} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#1B4332" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#1B4332" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#D4A373" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#D4A373" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(value) => formatBRL(Number(value ?? 0))}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid rgba(0,0,0,0.08)',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="receitas"
                        name="Entrou"
                        stroke="#1B4332"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#revGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="despesas"
                        name="Saiu"
                        stroke="#D4A373"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#expGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="min-w-0 overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5">
              <h2 className="text-base font-bold truncate">Composição do Plantel</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
                Animais ativos por categoria
              </p>
              <div className="h-[240px] w-full min-w-0">
                {herdCategoryData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center px-4 text-xs text-neutral-500 dark:text-neutral-400">
                    Nenhum cavalo cadastrado no plantel ainda.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={herdCategoryData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid rgba(0,0,0,0.08)',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="total" name="Animais" fill="#1B4332" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Urgent Timeline & Today's Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="min-w-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold truncate">Linha do Tempo de Alertas Urgentes</h2>
            <button
              type="button"
              onClick={() => onNavigate('sanidade')}
              className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373] hover:underline whitespace-nowrap shrink-0"
            >
              Ver todos
            </button>
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {stats.healthAlerts.map((item) => (
              <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{item.horseName} · {item.title}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {item.category} · Vencimento {item.nextDueDate || item.eventDate} · {item.status}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            {stats.lowStock.map((item) => (
              <div key={item.id} className="py-3 last:pb-0 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">Estoque Baixo: {item.name}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
                      Atual: {item.quantity} {item.unit} · Mínimo: {item.minQuantity} {item.unit}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            {stats.healthAlerts.length === 0 && stats.lowStock.length === 0 && (
              <p className="text-sm text-neutral-500 py-4">
                Nenhum alerta urgente no momento. Tudo em conformidade.
              </p>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold truncate">Agenda do Dia & Competições</h2>
            <button
              type="button"
              onClick={() => onNavigate('treinamento')}
              className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373] hover:underline whitespace-nowrap shrink-0"
            >
              Abrir agenda
            </button>
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {training.length === 0 ? (
              <p className="text-sm text-neutral-500 py-4">
                Nenhum treino ou competição agendado ainda.
              </p>
            ) : (
              training.slice(0, 4).map((ev) => (
                <div key={ev.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <Calendar className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{ev.horseName} · {ev.title}</p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums truncate">
                        {ev.eventDate} · {ev.kind} · {ev.trainer || 'Equipe Técnica'}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
