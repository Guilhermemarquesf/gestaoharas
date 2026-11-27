import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { RotateCcw, SlidersHorizontal, TrendingDown, TrendingUp } from 'lucide-react';
import { useHaras } from '../context/HarasContext';

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

const MONTHS_LABELS = [
  'Mês 1',
  'Mês 2',
  'Mês 3',
  'Mês 4',
  'Mês 5',
  'Mês 6',
  'Mês 7',
  'Mês 8',
  'Mês 9',
  'Mês 10',
  'Mês 11',
  'Mês 12',
];

export const ScenarioSimulator: React.FC = () => {
  const { finance, horses, activeHaras } = useHaras();

  const [revenueDeltaPct, setRevenueDeltaPct] = useState(10);
  const [fixedCostCutPct, setFixedCostCutPct] = useState(10);
  const [variableCostCutPct, setVariableCostCutPct] = useState(0);
  const [horseDelta, setHorseDelta] = useState(0);

  const projection = useMemo(() => {
    const activeHorses = horses.filter((h) => h.status === 'Ativo').length;
    const monthlyRevenue = finance
      .filter((t) => t.txType === 'Receita')
      .reduce((acc, t) => acc + t.amount, 0);
    const monthlyVariableExpenses = finance
      .filter((t) => t.txType === 'Despesa')
      .reduce((acc, t) => acc + t.amount, 0);
    const monthlyFixedCost = activeHorses * activeHaras.fixedCostPerHorse;

    const currentMonthlyNet = monthlyRevenue - monthlyVariableExpenses - monthlyFixedCost;
    const currentAnnualNet = currentMonthlyNet * 12;

    const simHorsesCount = Math.max(0, activeHorses + horseDelta);
    const horseScale = activeHorses > 0 ? simHorsesCount / activeHorses : 1;

    const simMonthlyRevenue = monthlyRevenue * (1 + revenueDeltaPct / 100) * (horseDelta > 0 ? 1 + horseDelta * 0.05 : 1);
    const simFixedPerHorse = activeHaras.fixedCostPerHorse * (1 - fixedCostCutPct / 100);
    const simMonthlyFixed = simHorsesCount * simFixedPerHorse;
    const simMonthlyVariable =
      monthlyVariableExpenses * (1 - variableCostCutPct / 100) * horseScale;

    const simMonthlyNet = simMonthlyRevenue - simMonthlyVariable - simMonthlyFixed;
    const simAnnualNet = simMonthlyNet * 12;
    const annualImpact = simAnnualNet - currentAnnualNet;

    const cumulativeChartData = MONTHS_LABELS.map((month, idx) => ({
      month,
      atual: Math.round(currentMonthlyNet * (idx + 1)),
      simulado: Math.round(simMonthlyNet * (idx + 1)),
    }));

    return {
      activeHorses,
      simHorsesCount,
      monthlyRevenue,
      simMonthlyRevenue,
      monthlyFixedCost,
      simMonthlyFixed,
      simFixedPerHorse,
      currentMonthlyNet,
      simMonthlyNet,
      currentAnnualNet,
      simAnnualNet,
      annualImpact,
      cumulativeChartData,
    };
  }, [
    finance,
    horses,
    activeHaras.fixedCostPerHorse,
    revenueDeltaPct,
    fixedCostCutPct,
    variableCostCutPct,
    horseDelta,
  ]);

  const isNeutral =
    revenueDeltaPct === 0 && fixedCostCutPct === 0 && variableCostCutPct === 0 && horseDelta === 0;

  return (
    <section
      aria-label="Simulador de cenários financeiros"
      className="space-y-5 min-w-0"
    >
      {/* Header & Quick Presets */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[#1B4332] dark:text-[#D4A373]">
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold">Simulador de Cenários (&ldquo;E se...&rdquo;)</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold mt-0.5">
              Estime o resultado final do ano antes de tomar decisões
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Ajuste as barras deslizantes para testar aumentos de mensalidades/coberturas, cortes de gastos fixos ou mudança no plantel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setRevenueDeltaPct(10);
                setFixedCostCutPct(0);
                setVariableCostCutPct(0);
                setHorseDelta(0);
              }}
              className="min-h-[34px] px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
            >
              +10% mensalidades
            </button>
            <button
              type="button"
              onClick={() => {
                setRevenueDeltaPct(0);
                setFixedCostCutPct(15);
                setVariableCostCutPct(0);
                setHorseDelta(0);
              }}
              className="min-h-[34px] px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
            >
              -15% gastos fixos
            </button>
            {!isNeutral && (
              <button
                type="button"
                onClick={() => {
                  setRevenueDeltaPct(0);
                  setFixedCostCutPct(0);
                  setVariableCostCutPct(0);
                  setHorseDelta(0);
                }}
                className="min-h-[34px] px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Zerar</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Interactive Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
          <div className="rounded-xl bg-neutral-50 dark:bg-[#0D1411] p-4 border border-neutral-200/70 dark:border-neutral-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Aumento nas mensalidades / preços</span>
              <strong className="font-mono-num text-[#1B4332] dark:text-[#D4A373]">
                {revenueDeltaPct > 0 ? `+${revenueDeltaPct}%` : `${revenueDeltaPct}%`}
              </strong>
            </div>
            <input
              type="range"
              aria-label="Aumento percentual nas mensalidades e receitas"
              min={-30}
              max={50}
              step={5}
              value={revenueDeltaPct}
              onChange={(e) => setRevenueDeltaPct(Number(e.target.value))}
              className="w-full accent-[#1B4332] dark:accent-[#D4A373]"
            />
            <p className="text-[11px] text-neutral-500 tabular-nums">
              Entrada/mês: {formatBRL(projection.monthlyRevenue)} →{' '}
              <strong className="text-neutral-800 dark:text-neutral-200">
                {formatBRL(projection.simMonthlyRevenue)}
              </strong>
            </p>
          </div>

          <div className="rounded-xl bg-neutral-50 dark:bg-[#0D1411] p-4 border border-neutral-200/70 dark:border-neutral-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Redução nos gastos fixos</span>
              <strong className="font-mono-num text-[#1B4332] dark:text-[#D4A373]">
                -{fixedCostCutPct}%
              </strong>
            </div>
            <input
              type="range"
              aria-label="Redução percentual nos gastos fixos"
              min={0}
              max={40}
              step={5}
              value={fixedCostCutPct}
              onChange={(e) => setFixedCostCutPct(Number(e.target.value))}
              className="w-full accent-[#1B4332] dark:accent-[#D4A373]"
            />
            <p className="text-[11px] text-neutral-500 tabular-nums">
              Baia/mês: {formatBRL(activeHaras.fixedCostPerHorse)} →{' '}
              <strong className="text-neutral-800 dark:text-neutral-200">
                {formatBRL(projection.simFixedPerHorse)}
              </strong>
            </p>
          </div>

          <div className="rounded-xl bg-neutral-50 dark:bg-[#0D1411] p-4 border border-neutral-200/70 dark:border-neutral-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Economia em ração / insumos</span>
              <strong className="font-mono-num text-[#1B4332] dark:text-[#D4A373]">
                -{variableCostCutPct}%
              </strong>
            </div>
            <input
              type="range"
              aria-label="Economia percentual em gastos variáveis"
              min={0}
              max={35}
              step={5}
              value={variableCostCutPct}
              onChange={(e) => setVariableCostCutPct(Number(e.target.value))}
              className="w-full accent-[#1B4332] dark:accent-[#D4A373]"
            />
            <p className="text-[11px] text-neutral-500">
              Simula compras no atacado ou redução de desperdício nas baias.
            </p>
          </div>

          <div className="rounded-xl bg-neutral-50 dark:bg-[#0D1411] p-4 border border-neutral-200/70 dark:border-neutral-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Variação de cavalos no plantel</span>
              <strong className="font-mono-num text-[#1B4332] dark:text-[#D4A373]">
                {horseDelta > 0 ? `+${horseDelta}` : horseDelta} ({projection.simHorsesCount})
              </strong>
            </div>
            <input
              type="range"
              aria-label="Variação no número de cavalos"
              min={-5}
              max={10}
              step={1}
              value={horseDelta}
              onChange={(e) => setHorseDelta(Number(e.target.value))}
              className="w-full accent-[#1B4332] dark:accent-[#D4A373]"
            />
            <p className="text-[11px] text-neutral-500 tabular-nums">
              Base atual: {projection.activeHorses} cavalo(s) ativo(s).
            </p>
          </div>
        </div>

        {/* Annual Result Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
            <p className="text-xs text-neutral-500">Resultado atual no fim do ano</p>
            <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1">
              {formatBRL(projection.currentAnnualNet)}
            </p>
            <p className="text-[11px] text-neutral-400 mt-0.5 tabular-nums">
              {formatBRL(projection.currentMonthlyNet)}/mês (líquido)
            </p>
          </div>

          <div className="rounded-xl border border-[#1B4332]/30 dark:border-[#D4A373]/40 bg-[#1B4332]/5 dark:bg-[#D4A373]/10 p-4">
            <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
              Resultado simulado no fim do ano
            </p>
            <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1 text-[#1B4332] dark:text-[#D4A373]">
              {formatBRL(projection.simAnnualNet)}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
              {formatBRL(projection.simMonthlyNet)}/mês com os ajustes
            </p>
          </div>

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
            <p className="text-xs text-neutral-500">Impacto líquido no ano</p>
            <div className="flex items-center gap-2 mt-1">
              {projection.annualImpact >= 0 ? (
                <TrendingUp className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              ) : (
                <TrendingDown className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
              )}
              <p
                className={`text-xl sm:text-2xl font-bold tabular-nums ${
                  projection.annualImpact >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {projection.annualImpact >= 0 ? '+' : ''}
                {formatBRL(projection.annualImpact)}
              </p>
            </div>
            <p className="text-[11px] text-neutral-400 mt-0.5 tabular-nums">
              Diferença acumulada em 12 meses
            </p>
          </div>
        </div>
      </div>

      {/* 12-Month Cumulative Comparison Chart */}
      <div className="min-w-0 overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5">
        <div className="mb-4">
          <h3 className="text-sm sm:text-base font-bold">
            Projeção Acumulada em 12 Meses (Cenário Atual x Simulado)
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Evolução mês a mês do saldo líquido acumulado ao longo de 1 ano
          </p>
        </div>
        <div className="h-[250px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={projection.cumulativeChartData}
              margin={{ top: 8, right: 10, left: -6, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip
                formatter={(value) => formatBRL(Number(value ?? 0))}
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid rgba(0,0,0,0.08)',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="atual" name="Cenário Atual" fill="#9CA3AF" radius={[4, 4, 0, 0]} />
              <Bar dataKey="simulado" name="Cenário Simulado" fill="#1B4332" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
};
