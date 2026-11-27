import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { FileDown, Stethoscope } from 'lucide-react';
import { exportHealth7DaysPdf } from '../utils/pdfExport';
import type { Haras, HealthCategory, HealthRecord } from '../types';

interface SanidadeReport7DaysProps {
  records: HealthRecord[];
  haras: Haras;
  onExported?: () => void;
}

const CATEGORIES: { key: HealthCategory; shortLabel: string }[] = [
  { key: 'Vacina', shortLabel: 'Vacina' },
  { key: 'Vermífugo', shortLabel: 'Vermífugo' },
  { key: 'Exame AIE/Mormo', shortLabel: 'AIE/Mormo' },
  { key: 'Clínico', shortLabel: 'Clínico' },
  { key: 'Ferrageamento', shortLabel: 'Cascos' },
];

const BAR_COLORS = ['#1B4332', '#2D6A4F', '#D4A373', '#40916C', '#9E7447'];

function parseLocalIsoDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day, 12, 0, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatBrShort(iso: string): string {
  const d = parseLocalIsoDate(iso);
  if (!d) return iso;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

export const SanidadeReport7Days: React.FC<SanidadeReport7DaysProps> = ({
  records,
  haras,
  onExported,
}) => {
  const [chartScope, setChartScope] = useState<'7d' | 'all'>('7d');

  const { recentRecords, periodLabel, uniqueAnimals, totalCost, topCategory } = useMemo(() => {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const start = new Date(today);
    start.setDate(start.getDate() - 7);

    const recent = records
      .filter((r) => {
        const dt = parseLocalIsoDate(r.eventDate);
        if (!dt) return false;
        const diffDays = (today.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24);
        return diffDays >= -0.5 && diffDays <= 7.5;
      })
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));

    const animals = new Set(recent.map((r) => r.horseId || r.horseName)).size;
    const costSum = recent.reduce((acc, r) => acc + (r.cost || 0), 0);

    const counts: Record<string, number> = {};
    recent.forEach((r) => {
      counts[r.category] = (counts[r.category] || 0) + 1;
    });
    const topEntry = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];

    const startStr = start.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    const endStr = today.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

    return {
      recentRecords: recent,
      periodLabel: `${startStr} a ${endStr}`,
      uniqueAnimals: animals,
      totalCost: costSum,
      topCategory: topEntry ? `${topEntry[0]} (${topEntry[1]})` : '—',
    };
  }, [records]);

  const frequencyData = useMemo(() => {
    const source = chartScope === '7d' ? recentRecords : records;
    return CATEGORIES.map((cat) => ({
      name: cat.shortLabel,
      fullCategory: cat.key,
      frequencia: source.filter((r) => r.category === cat.key).length,
    }));
  }, [chartScope, recentRecords, records]);

  return (
    <section
      aria-label="Relatório consolidado dos últimos 7 dias"
      className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 sm:px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373] shrink-0" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight">
              Relatório Consolidado — Últimos 7 Dias
            </h2>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
            Janela de {periodLabel} · Síntese de tratamentos realizados e frequência veterinária
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            exportHealth7DaysPdf(haras, recentRecords);
            onExported?.();
          }}
          className="min-h-[38px] px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
        >
          <FileDown className="w-4 h-4" />
          <span>Exportar PDF 7 Dias</span>
        </button>
      </div>

      {/* Consolidated Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-neutral-100 dark:divide-neutral-800 border-b border-neutral-100 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#0D1411]/50">
        <div className="px-4 sm:px-5 py-3">
          <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            Tratamentos (7 dias)
          </p>
          <p className="mt-0.5 text-xl font-bold tabular-nums text-[#1B4332] dark:text-[#D4A373]">
            {recentRecords.length}
          </p>
        </div>
        <div className="px-4 sm:px-5 py-3">
          <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            Animais Atendidos
          </p>
          <p className="mt-0.5 text-xl font-bold tabular-nums">{uniqueAnimals}</p>
        </div>
        <div className="px-4 sm:px-5 py-3">
          <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            Investimento no Período
          </p>
          <p className="mt-0.5 text-xl font-bold tabular-nums">{formatBRL(totalCost)}</p>
        </div>
        <div className="px-4 sm:px-5 py-3 min-w-0">
          <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            Principal Intervenção
          </p>
          <p className="mt-0.5 text-sm sm:text-base font-bold truncate pt-1">{topCategory}</p>
        </div>
      </div>

      {/* Two-Column Body: Consolidated Table + Recharts BarChart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-100 dark:divide-neutral-800">
        {/* Consolidated List of Treatments in Last 7 Days */}
        <div className="lg:col-span-7 p-4 sm:p-5 min-w-0">
          <h3 className="text-sm font-bold mb-3">Tratamentos Realizados no Período</h3>

          {recentRecords.length === 0 ? (
            <div className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
              Nenhum tratamento sanitário foi registrado nos últimos 7 dias.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {recentRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                      <span className="font-mono-num font-semibold text-[#1B4332] dark:text-[#D4A373]">
                        {formatBrShort(rec.eventDate)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-neutral-700 dark:text-neutral-300">
                        {rec.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{rec.status}</span>
                    </div>
                    <p className="text-sm font-semibold truncate">
                      {rec.horseName} — {rec.title}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                      {rec.professionalName || 'Equipe Veterinária'}
                      {rec.activeIngredient ? ` · Ativo: ${rec.activeIngredient}` : ''}
                    </p>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-sm font-bold font-mono-num tabular-nums">
                      {rec.cost ? formatBRL(rec.cost) : '—'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recharts Intervention Frequency Bar Chart */}
        <div className="lg:col-span-5 p-4 sm:p-5 min-w-0 overflow-hidden flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">Frequência de Intervenções</h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Quantidade por tipo de atendimento veterinário
              </p>
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-neutral-100 dark:bg-[#0D1411] border border-neutral-200 dark:border-neutral-800 shrink-0">
              <button
                type="button"
                onClick={() => setChartScope('7d')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                  chartScope === '7d'
                    ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                7 dias
              </button>
              <button
                type="button"
                onClick={() => setChartScope('all')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                  chartScope === 'all'
                    ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                Histórico
              </button>
            </div>
          </div>

          <div className="h-[210px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={frequencyData}
                margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.16} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11 }}
                  interval={0}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(val) => [`${Number(val ?? 0)} procedimento(s)`, 'Frequência']}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullCategory || ''
                  }
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid rgba(0,0,0,0.08)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="frequencia" name="Frequência" radius={[6, 6, 0, 0]} maxBarSize={38}>
                  {frequencyData.map((entry, idx) => (
                    <Cell
                      key={entry.fullCategory}
                      fill={BAR_COLORS[idx % BAR_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
};
