import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Compass,
  HeartHandshake,
  Layers,
  Sparkles,
  Stethoscope,
  Wallet,
  X,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import { requestBrowserNotificationPermission } from '../utils/browserNotifications';
import type { AppModuleId } from '../types';

interface OnboardingModalProps {
  onNavigate: (module: AppModuleId) => void;
}

const GOALS: {
  id: string;
  title: string;
  desc: string;
  targetModule: AppModuleId;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'finance',
    title: 'Controlar gastos e saber quanto sobra',
    desc: 'Lançar contas rápido, ver quanto custa cada cavalo e cobrar no WhatsApp.',
    targetModule: 'financeiro',
    icon: Wallet,
  },
  {
    id: 'health',
    title: 'Cuidar das vacinas, exames e saúde',
    desc: 'Não perder prazos de AIE/Mormo, vermífugos e receber alertas automáticos.',
    targetModule: 'sanidade',
    icon: Stethoscope,
  },
  {
    id: 'daily',
    title: 'Organizar baias, ração e estoque',
    desc: 'Saber o que cada cavalo come e quando a ração ou feno estão acabando.',
    targetModule: 'nutricao',
    icon: HeartHandshake,
  },
  {
    id: 'all',
    title: 'Gerenciar todo o Haras em um só lugar',
    desc: 'Começar pela tela inicial com visão resumida de plantel, saúde e caixa.',
    targetModule: 'dashboard',
    icon: Compass,
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ onNavigate }) => {
  const { activeHaras, uiMode, onboardingOpen, setOnboardingOpen, completeOnboarding, notify } =
    useHaras();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedGoal, setSelectedGoal] = useState(GOALS[3]);
  const [chosenMode, setChosenMode] = useState<'simple' | 'complete'>(uiMode);
  const [harasName, setHarasName] = useState(activeHaras.name);
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setHarasName(activeHaras.name);
  }, [activeHaras.id, activeHaras.name, onboardingOpen]);

  if (!onboardingOpen) return null;

  const handleFinish = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      await completeOnboarding({
        harasName: harasName.trim() || activeHaras.name,
        uiMode: chosenMode,
      });
      onNavigate(selectedGoal.targetModule);
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    try {
      await completeOnboarding({ uiMode: chosenMode });
      setOnboardingOpen(false);
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
      setOnboardingOpen(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="text-xs font-bold text-[#1B4332] dark:text-[#D4A373]">
              Guia Rápido · Passo {step} de 3
            </p>
            <h2 className="font-display text-xl font-bold mt-0.5">
              {step === 1
                ? 'Qual é o seu objetivo principal hoje?'
                : step === 2
                  ? 'Como prefere usar o sistema?'
                  : 'Toque final no seu Haras'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            className="text-xs font-semibold text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 inline-flex items-center gap-1 py-1 px-2 rounded-lg"
          >
            <span>Pular</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step progress bar */}
        <div className="grid grid-cols-3 gap-1.5 mb-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1.5 rounded-full transition-colors ${
                step >= n
                  ? 'bg-[#1B4332] dark:bg-[#D4A373]'
                  : 'bg-neutral-200 dark:bg-neutral-800'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-2.5">
            {GOALS.map((goal) => {
              const Icon = goal.icon;
              const selected = selectedGoal.id === goal.id;
              return (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => setSelectedGoal(goal)}
                  className={`w-full text-left p-3.5 rounded-xl border flex items-start gap-3 transition-colors ${
                    selected
                      ? 'border-[#1B4332] bg-[#1B4332]/5 dark:border-[#D4A373] dark:bg-[#D4A373]/10'
                      : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-[#1B4332]/10 dark:bg-[#D4A373]/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{goal.title}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {goal.desc}
                    </p>
                  </div>
                </button>
              );
            })}
            <div className="pt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-[42px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>Continuar</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setChosenMode('simple')}
              className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3 ${
                chosenMode === 'simple'
                  ? 'border-[#1B4332] bg-[#1B4332]/5 dark:border-[#D4A373] dark:bg-[#D4A373]/10'
                  : 'border-neutral-200 dark:border-neutral-800'
              }`}
            >
              <Sparkles className="w-5 h-5 text-[#1B4332] dark:text-[#D4A373] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold">Modo Simples (Foco no dia a dia)</p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  Tela limpa e direta: mostra apenas o dinheiro que entrou/saiu, avisos urgentes, cavalos e estoque. Ideal para usar rápido no celular.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setChosenMode('complete')}
              className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3 ${
                chosenMode === 'complete'
                  ? 'border-[#1B4332] bg-[#1B4332]/5 dark:border-[#D4A373] dark:bg-[#D4A373]/10'
                  : 'border-neutral-200 dark:border-neutral-800'
              }`}
            >
              <Layers className="w-5 h-5 text-[#1B4332] dark:text-[#D4A373] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold">Modo Completo (Gestão Avançada)</p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  Libera todos os módulos: gráficos, simulador &ldquo;E se...&rdquo;, reprodução, GTA, treinos e relatórios detalhados. Você pode trocar a qualquer momento no topo da tela.
                </p>
              </div>
            </button>

            <div className="pt-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[42px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="min-h-[42px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>Continuar</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form onSubmit={handleFinish} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold mb-1.5">
                Nome do seu Haras ou Fazenda
              </label>
              <input
                type="text"
                required
                value={harasName}
                onChange={(e) => setHarasName(e.target.value)}
                placeholder="Ex: Haras Boa Vista"
                className="w-full min-h-[42px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-sm"
              />
              <p className="text-[11px] text-neutral-500 mt-1">
                Seu haras começa limpo e pronto para você cadastrar seus próprios animais, contas e lembretes.
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Receber avisos de vacinas e vermífugos</p>
                  <p className="text-[11px] text-neutral-500">
                    O navegador avisa quando chegar a hora de um cuidado sanitário.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await requestBrowserNotificationPermission();
                  if (res === 'granted') {
                    setNotifEnabled(true);
                    notify('Avisos ativados neste aparelho!');
                  } else {
                    notify('Você pode ativar os avisos depois na aba Sanidade.');
                  }
                }}
                className={`min-h-[34px] px-3 rounded-lg font-semibold shrink-0 whitespace-nowrap ${
                  notifEnabled
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border border-neutral-200 dark:border-neutral-700'
                }`}
              >
                {notifEnabled ? 'Ativado' : 'Ativar'}
              </button>
            </div>

            <div className="pt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-[42px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 font-semibold"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-bold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{saving ? 'Preparando...' : 'Abrir Meu Painel'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
