import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Lightbulb,
  MessageCircle,
  Syringe,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { sendInventoryRestockWhatsApp } from '../utils/whatsapp';
import type { AppModuleId } from '../types';

interface ProactiveInsightsCardProps {
  onNavigate: (module: AppModuleId) => void;
}

interface InsightCardItem {
  id: string;
  categoryLabel: string;
  tone: 'warning' | 'danger' | 'neutral' | 'positive';
  headline: string;
  detail: string;
  ctaLabel: string;
  onAction: () => void;
  isWhatsApp?: boolean;
  icon: React.FC<{ className?: string }>;
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

export const ProactiveInsightsCard: React.FC<ProactiveInsightsCardProps> = ({ onNavigate }) => {
  const { activeHaras, finance, health, healthReminders, inventory, reproduction } = useHaras();

  const insights = useMemo<InsightCardItem[]>(() => {
    const cards: InsightCardItem[] = [];
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const in14Days = new Date(now);
    in14Days.setDate(in14Days.getDate() + 14);
    const todayIso = now.toISOString().slice(0, 10);
    const in14DaysIso = in14Days.toISOString().slice(0, 10);

    // 1. Sanitary analysis: vaccines, exams & due health procedures in the next days
    const dueOrUrgentHealth = health.filter((h) => {
      if (h.status === 'Atenção' || h.status === 'Vencido') return true;
      if (h.nextDueDate && h.nextDueDate >= todayIso && h.nextDueDate <= in14DaysIso) {
        return h.status !== 'Concluído';
      }
      return false;
    });
    const activeReminders = healthReminders.filter((r) => r.active);
    const vaccineCount = dueOrUrgentHealth.filter((h) => h.category === 'Vacina').length;
    const examCount = dueOrUrgentHealth.filter((h) => h.category === 'Exame AIE/Mormo').length;

    if (dueOrUrgentHealth.length > 0 || activeReminders.length > 0) {
      const summaryParts: string[] = [];
      if (vaccineCount > 0) summaryParts.push(`${vaccineCount} vacina(s)`);
      if (examCount > 0) summaryParts.push(`${examCount} exame(s) AIE/Mormo`);
      const otherCount = dueOrUrgentHealth.length - vaccineCount - examCount;
      if (otherCount > 0) summaryParts.push(`${otherCount} outro(s) cuidado(s)`);

      const headline =
        dueOrUrgentHealth.length > 0
          ? `${dueOrUrgentHealth.length} cuidado(s) sanitário(s) vencem nos próximos dias`
          : `${activeReminders.length} lembrete(s) de saúde programado(s)`;

      const detail =
        summaryParts.length > 0
          ? `${summaryParts.join(', ')} exigindo atenção.${
              activeReminders.length > 0
                ? ` Mais ${activeReminders.length} lembrete(s) recorrente(s) ativo(s).`
                : ''
            }`
          : 'Mantenha vacinas e vermífugos em dia para evitar atrasos no plantel.';

      cards.push({
        id: 'sanidade_due',
        categoryLabel: 'Sanidade · Próxima semana',
        tone: dueOrUrgentHealth.some((h) => h.status === 'Vencido') ? 'danger' : 'warning',
        headline,
        detail,
        ctaLabel: 'Ver agenda sanitária',
        onAction: () => onNavigate('sanidade'),
        icon: Syringe,
      });
    }

    // 2. Financial trend analysis: month-over-month category or expense variation
    const expenses = finance.filter((t) => t.txType === 'Despesa');
    const totalExpenses = expenses.reduce((acc, t) => acc + t.amount, 0);
    if (expenses.length > 0 && totalExpenses > 0) {
      const months = Array.from(
        new Set(expenses.map((t) => t.dueDate.slice(0, 7)).filter(Boolean))
      ).sort();

      let trendBuilt = false;
      if (months.length >= 2) {
        const currMonth = months[months.length - 1];
        const prevMonth = months[months.length - 2];
        const currByCat: Record<string, number> = {};
        const prevByCat: Record<string, number> = {};

        expenses.forEach((t) => {
          const m = t.dueDate.slice(0, 7);
          if (m === currMonth) currByCat[t.category] = (currByCat[t.category] || 0) + t.amount;
          if (m === prevMonth) prevByCat[t.category] = (prevByCat[t.category] || 0) + t.amount;
        });

        let bestCat = '';
        let bestPct = 0;
        let bestCurr = 0;
        Object.entries(currByCat).forEach(([cat, val]) => {
          const prevVal = prevByCat[cat] || 0;
          if (prevVal > 0) {
            const pct = Math.round(((val - prevVal) / prevVal) * 100);
            if (Math.abs(pct) >= Math.abs(bestPct)) {
              bestCat = cat;
              bestPct = pct;
              bestCurr = val;
            }
          }
        });

        if (bestCat) {
          trendBuilt = true;
          cards.push({
            id: 'finance_mom_cat',
            categoryLabel: 'Financeiro · Variação mensal',
            tone: bestPct > 0 ? 'warning' : 'positive',
            headline: `Seus gastos com ${bestCat} ${bestPct >= 0 ? 'subiram' : 'caíram'} ${Math.abs(bestPct)}% este mês`,
            detail: `Total acumulado de ${formatBRL(bestCurr)} nesta categoria frente ao mês anterior.`,
            ctaLabel: 'Analisar contas',
            onAction: () => onNavigate('financeiro'),
            icon: bestPct > 0 ? TrendingUp : TrendingDown,
          });
        }
      }

      if (!trendBuilt) {
        const byCat: Record<string, number> = {};
        expenses.forEach((t) => {
          byCat[t.category] = (byCat[t.category] || 0) + t.amount;
        });
        const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
        const topCat = sortedCats[0];
        if (topCat) {
          const sharePct = Math.round((topCat[1] / totalExpenses) * 100);
          // Compare against historical average expense baseline (R$ 11.075 across Jul-Out)
          const baselineAvg = 11075;
          const totalDeltaPct = Math.round(((totalExpenses - baselineAvg) / baselineAvg) * 100);
          const deltaText =
            totalDeltaPct > 0
              ? `Gastos totais subiram ${totalDeltaPct}% frente à média anterior (${formatBRL(totalExpenses)}).`
              : `Gastos totais ficaram ${Math.abs(totalDeltaPct)}% abaixo da média anterior (${formatBRL(totalExpenses)}).`;

          cards.push({
            id: 'finance_top_cat',
            categoryLabel: 'Financeiro · Atenção aos gastos',
            tone: sharePct >= 40 ? 'warning' : 'neutral',
            headline: `"${topCat[0]}" concentra ${sharePct}% das saídas (${formatBRL(topCat[1])})`,
            detail: deltaText,
            ctaLabel: 'Abrir financeiro',
            onAction: () => onNavigate('financeiro'),
            icon: TrendingUp,
          });
        }
      }
    }

    // 3. Open payables alert
    const openPayablesList = finance.filter((t) => t.txType === 'Despesa' && !t.paid);
    const openPayablesTotal = openPayablesList.reduce((acc, t) => acc + t.amount, 0);
    if (openPayablesTotal > 0) {
      cards.push({
        id: 'open_payables',
        categoryLabel: 'Contas para pagar',
        tone: 'warning',
        headline: `${formatBRL(openPayablesTotal)} em ${openPayablesList.length} conta(s) em aberto`,
        detail: 'Confira os vencimentos próximos ou envie o comprovante/cobrança pelo WhatsApp.',
        ctaLabel: 'Ver vencimentos',
        onAction: () => onNavigate('financeiro'),
        icon: Wallet,
      });
    }

    // 4. Low inventory / stock autonomy with 1-click WhatsApp restock
    const lowStock = inventory.filter((i) => i.quantity <= i.minQuantity);
    if (lowStock.length > 0) {
      const topItem = lowStock[0];
      const daysLeft =
        topItem.dailyConsumption && topItem.dailyConsumption > 0
          ? Math.floor(topItem.quantity / topItem.dailyConsumption)
          : null;
      cards.push({
        id: 'low_stock',
        categoryLabel: 'Estoque · Reposição',
        tone: 'danger',
        headline: `${topItem.name} abaixo do mínimo (${topItem.quantity} ${topItem.unit})`,
        detail:
          daysLeft !== null
            ? `Autonomia estimada de apenas ${daysLeft} dia(s) com o consumo atual do plantel.`
            : `${lowStock.length} item(ns) no almoxarifado precisam de reposição.`,
        ctaLabel: 'Pedir no WhatsApp',
        onAction: () => sendInventoryRestockWhatsApp(activeHaras.name, topItem),
        isWhatsApp: true,
        icon: AlertTriangle,
      });
    } else {
      const pregnant = reproduction.filter((r) => r.pregnancyStatus === 'Positivo').length;
      if (pregnant > 0) {
        cards.push({
          id: 'maternity',
          categoryLabel: 'Reprodução · Maternidade',
          tone: 'positive',
          headline: `${pregnant} égua(s) prenhe(s) em acompanhamento`,
          detail: 'Consulte previsões de parto, vacinas pré-parto e cuidados neonatais.',
          ctaLabel: 'Ver reprodução',
          onAction: () => onNavigate('reproducao'),
          icon: Lightbulb,
        });
      }
    }

    return cards.slice(0, 4);
  }, [activeHaras.name, finance, health, healthReminders, inventory, reproduction, onNavigate]);

  if (insights.length === 0) return null;

  return (
    <section aria-label="Insights Proativos do Haras" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-[#8A5A2B] dark:text-[#D4A373] shrink-0" />
          <h2 className="text-sm sm:text-base font-bold text-[#14201B] dark:text-[#F1F5F3]">
            Insights Proativos · O que merece sua atenção hoje
          </h2>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {insights.map((card) => {
          const Icon = card.icon;
          const toneHeaderColor =
            card.tone === 'danger'
              ? 'text-red-700 dark:text-red-400'
              : card.tone === 'warning'
                ? 'text-amber-700 dark:text-amber-400'
                : card.tone === 'positive'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-[#1B4332] dark:text-[#D4A373]';

          return (
            <article
              key={card.id}
              className="min-w-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${toneHeaderColor}`}>
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{card.categoryLabel}</span>
                </div>
                <h3 className="text-sm font-bold text-[#14201B] dark:text-[#F1F5F3] leading-snug">
                  {card.headline}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed tabular-nums">
                  {card.detail}
                </p>
              </div>

              <button
                type="button"
                onClick={card.onAction}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap self-start transition-colors ${
                  card.isWhatsApp
                    ? 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600/25'
                    : 'border border-neutral-200 dark:border-neutral-700 text-[#1B4332] dark:text-[#D4A373] hover:bg-neutral-50 dark:hover:bg-neutral-800'
                }`}
              >
                {card.isWhatsApp ? (
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{card.ctaLabel}</span>
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
};
