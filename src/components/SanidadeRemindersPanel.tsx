import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
  MessageCircle,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import { sendReminderWhatsApp } from '../utils/whatsapp';
import {
  addDaysToIsoDate,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
  todayLocalIso,
  type BrowserNotificationState,
} from '../utils/browserNotifications';
import type { HealthCategory, HealthReminder } from '../types';

const FREQUENCY_PRESETS = [
  { days: 7, label: 'Semanal (7 dias)' },
  { days: 15, label: 'Quinzenal (15 dias)' },
  { days: 30, label: 'Mensal (30 dias)' },
  { days: 60, label: 'Bimestral / AIE (60 dias)' },
  { days: 90, label: 'Trimestral / Vermífugo (90 dias)' },
  { days: 180, label: 'Semestral / Vacina (180 dias)' },
  { days: 365, label: 'Anual (365 dias)' },
];

export const SanidadeRemindersPanel: React.FC = () => {
  const {
    activeHaras,
    healthReminders,
    horses,
    saveHealthReminder,
    deleteHealthReminder,
    notify,
  } = useHaras();

  const [permission, setPermission] = useState<BrowserNotificationState>(() =>
    getBrowserNotificationPermission()
  );
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<HealthCategory>('Vacina');
  const [horseId, setHorseId] = useState('');
  const [presetDays, setPresetDays] = useState<string>('90');
  const [customDays, setCustomDays] = useState('45');
  const [notifyTime, setNotifyTime] = useState('08:00');
  const [nextTriggerDate, setNextTriggerDate] = useState(() => todayLocalIso());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const todayIso = todayLocalIso();

  const sortedReminders = useMemo(
    () =>
      [...healthReminders].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.nextTriggerDate.localeCompare(b.nextTriggerDate);
      }),
    [healthReminders]
  );

  const handleRequestPermission = async (): Promise<BrowserNotificationState> => {
    const result = await requestBrowserNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      notify('Notificações do navegador ativadas para lembretes sanitários.');
    } else if (result === 'denied') {
      notify('Permissão de notificações bloqueada nas configurações do navegador.');
    } else if (result === 'unsupported') {
      notify('Este navegador não suporta a API de Notifications.');
    }
    return result;
  };

  const handleSendTest = async () => {
    let currentPerm = getBrowserNotificationPermission();
    if (currentPerm === 'default') {
      currentPerm = await handleRequestPermission();
    } else {
      setPermission(currentPerm);
    }

    if (currentPerm !== 'granted') {
      notify('Ative a permissão de notificações no navegador para testar o alerta.');
      return;
    }

    const ok = await sendBrowserNotification(
      'EquiGestor Haras — Teste de Lembrete Sanitário',
      'As notificações recorrentes de vacinação e vermifugação estão ativas neste dispositivo.',
      'equigestor_test_notification'
    );
    if (ok) {
      notify('Notificação de teste enviada para o navegador.');
    } else {
      notify('Não foi possível exibir a notificação do sistema neste contexto.');
    }
  };

  const handleNotifyReminderNow = async (rem: HealthReminder) => {
    let currentPerm = getBrowserNotificationPermission();
    if (currentPerm === 'default') {
      currentPerm = await handleRequestPermission();
    } else {
      setPermission(currentPerm);
    }

    if (currentPerm !== 'granted') {
      notify('Permita notificações do navegador para disparar este lembrete.');
      return;
    }

    const sent = await sendBrowserNotification(
      `Lembrete Sanitário: ${rem.title}`,
      `${rem.horseName} · ${rem.category} (${rem.frequencyLabel})`,
      `equigestor_manual_${rem.id}`
    );

    if (sent) {
      try {
        await saveHealthReminder({
          ...rem,
          lastNotifiedAt: new Date().toISOString(),
        });
        notify(`Notificação disparada para "${rem.title}".`);
      } catch (err) {
        notify(parseFriendlyFirestoreError(err), 'error');
      }
    }
  };

  const handleCompleteCycle = async (rem: HealthReminder) => {
    const nextDate = addDaysToIsoDate(todayIso, rem.frequencyDays);
    try {
      await saveHealthReminder({
        ...rem,
        nextTriggerDate: nextDate,
        lastNotifiedAt: new Date().toISOString(),
      });
      notify(`Ciclo concluído. Próximo alerta agendado para ${nextDate}.`);
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    }
  };

  const handleCreateRecommended = async () => {
    try {
      await saveHealthReminder({
        title: 'Reforço Vacinal Polivalente (Influenza & Tétano)',
        category: 'Vacina',
        horseName: 'Todo o Plantel',
        frequencyDays: 180,
        frequencyLabel: 'Semestral (180 dias)',
        notifyTime: '08:00',
        nextTriggerDate: todayIso,
        active: true,
        notes: 'Protocolo semestral preventivo.',
      });
      await saveHealthReminder({
        title: 'Vermifugação de Rotação Estratégica',
        category: 'Vermífugo',
        horseName: 'Todo o Plantel',
        frequencyDays: 90,
        frequencyLabel: 'Trimestral (90 dias)',
        notifyTime: '07:30',
        nextTriggerDate: addDaysToIsoDate(todayIso, 14),
        active: true,
        notes: 'Alternar princípio ativo a cada ciclo.',
      });
      notify('Lembretes recorrentes recomendados adicionados.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    }
  };

  const handleToggleReminder = async (rem: HealthReminder) => {
    try {
      await saveHealthReminder({ ...rem, active: !rem.active });
      notify(rem.active ? 'Lembrete pausado.' : 'Lembrete reativado.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    }
  };

  const handleDeleteReminder = async (id: string) => {
    try {
      await deleteHealthReminder(id);
      notify('Lembrete removido.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const days =
        presetDays === 'custom'
          ? Math.max(1, Math.min(730, Number(customDays) || 30))
          : Number(presetDays);
      const preset = FREQUENCY_PRESETS.find((p) => p.days === days);
      const frequencyLabel = preset ? preset.label : `A cada ${days} dias`;

      const targetHorse = horseId ? horses.find((h) => h.id === horseId) : undefined;

      await saveHealthReminder({
        title: title.trim(),
        category,
        horseId: targetHorse?.id,
        horseName: targetHorse ? targetHorse.name : 'Todo o Plantel',
        frequencyDays: days,
        frequencyLabel,
        notifyTime: notifyTime || '08:00',
        nextTriggerDate,
        active: true,
        notes: notes.trim() || undefined,
      });

      if (permission === 'default') {
        await handleRequestPermission();
      }

      setModalOpen(false);
      setTitle('');
      setHorseId('');
      setNotes('');
      notify('Lembrete recorrente agendado.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Agendamento de lembretes recorrentes de saúde"
      className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] overflow-hidden"
    >
      {/* Header & Browser Notification Permission Bar */}
      <div className="px-4 sm:px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373] shrink-0" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight">
              Lembretes Recorrentes & Notificações no Navegador
            </h2>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 flex flex-wrap items-center gap-1.5">
            <span>Status da API Notifications:</span>
            <strong
              className={
                permission === 'granted'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : permission === 'denied'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-amber-700 dark:text-amber-400'
              }
            >
              {permission === 'granted'
                ? 'Ativas neste navegador'
                : permission === 'denied'
                  ? 'Bloqueadas no navegador'
                  : permission === 'unsupported'
                    ? 'Navegador sem suporte'
                    : 'Aguardando autorização'}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {permission !== 'granted' && permission !== 'unsupported' && (
            <button
              type="button"
              onClick={handleRequestPermission}
              className="min-h-[38px] px-3.5 rounded-xl border border-[#1B4332]/30 dark:border-[#D4A373]/40 text-[#1B4332] dark:text-[#D4A373] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1B4332]/5 dark:hover:bg-[#D4A373]/10 whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Ativar Notificações</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSendTest}
            disabled={permission === 'unsupported'}
            className="min-h-[38px] px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-50 whitespace-nowrap"
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>Testar Alerta</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNextTriggerDate(todayLocalIso());
              setModalOpen(true);
            }}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Lembrete</span>
          </button>
        </div>
      </div>

      {/* Scheduled Reminders List */}
      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {sortedReminders.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-semibold">
              Nenhum lembrete recorrente agendado ainda.
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Programe ciclos automáticos de vacinação, vermifugação e exames com alerta direto no navegador.
            </p>
            <button
              type="button"
              onClick={handleCreateRecommended}
              className="min-h-[38px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              Criar Lembretes Recomendados (Vacina + Vermífugo)
            </button>
          </div>
        ) : (
          sortedReminders.map((rem) => {
            const isOverdue = rem.active && rem.nextTriggerDate < todayIso;
            const isDueToday = rem.active && rem.nextTriggerDate === todayIso;
            return (
              <div
                key={rem.id}
                className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        !rem.active
                          ? 'text-neutral-400'
                          : isOverdue
                            ? 'text-red-600 dark:text-red-400'
                            : isDueToday
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[#1B4332] dark:text-emerald-400'
                      }`}
                    >
                      {!rem.active
                        ? 'Pausado'
                        : isOverdue
                          ? 'Atrasado'
                          : isDueToday
                            ? 'Vence hoje'
                            : 'Agendado'}
                    </span>
                    <span className="text-neutral-400">·</span>
                    <span className="text-neutral-600 dark:text-neutral-300">{rem.category}</span>
                    <span className="text-neutral-400">·</span>
                    <span className="text-neutral-600 dark:text-neutral-300">{rem.horseName}</span>
                    <span className="text-neutral-400">·</span>
                    <span className="font-mono-num text-neutral-500 dark:text-neutral-400">
                      {rem.frequencyLabel} às {rem.notifyTime}
                    </span>
                  </div>

                  <p className="text-sm sm:text-base font-bold truncate">{rem.title}</p>

                  <p className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                    Próximo disparo: <strong className="font-mono-num">{rem.nextTriggerDate}</strong>
                    {rem.lastNotifiedAt
                      ? ` · Última notificação: ${rem.lastNotifiedAt.slice(0, 10)}`
                      : ''}
                    {rem.notes ? ` · ${rem.notes}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => sendReminderWhatsApp(activeHaras.name, rem)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600/25 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNotifyReminderNow(rem)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
                  >
                    <Bell className="w-3.5 h-3.5 text-[#1B4332] dark:text-[#D4A373]" />
                    <span>Notificar Agora</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCompleteCycle(rem)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Concluir Ciclo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleReminder(rem)}
                    title={rem.active ? 'Pausar recorrência' : 'Reativar recorrência'}
                    aria-label={rem.active ? 'Pausar lembrete' : 'Reativar lembrete'}
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    {rem.active ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDeleteReminder(rem.id)}
                    aria-label="Excluir lembrete"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {permission === 'denied' && (
        <div className="px-4 sm:px-6 py-3 border-t border-neutral-100 dark:border-neutral-800 bg-red-500/5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <BellOff className="w-4 h-4 shrink-0" />
          <span>
            As notificações estão bloqueadas pelo navegador. Clique no cadeado ao lado do endereço do site e altere &ldquo;Notificações&rdquo; para Permitir.
          </span>
        </div>
      )}

      {/* Modal: New Recurring Reminder */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Agendar Lembrete Recorrente</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Título do Lembrete *</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Vermifugação trimestral ou Reforço contra Raiva"
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Categoria Sanitária</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as HealthCategory)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Vacina">Vacina</option>
                    <option value="Vermífugo">Vermífugo</option>
                    <option value="Exame AIE/Mormo">Exame AIE/Mormo</option>
                    <option value="Clínico">Clínico</option>
                    <option value="Ferrageamento">Ferrageamento</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Animal / Abrangência</label>
                  <select
                    value={horseId}
                    onChange={(e) => setHorseId(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="">Todo o Plantel</option>
                    {horses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Recorrência</label>
                  <select
                    value={presetDays}
                    onChange={(e) => setPresetDays(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    {FREQUENCY_PRESETS.map((p) => (
                      <option key={p.days} value={String(p.days)}>
                        {p.label}
                      </option>
                    ))}
                    <option value="custom">Intervalo personalizado (dias)</option>
                  </select>
                </div>

                {presetDays === 'custom' ? (
                  <div>
                    <label className="block font-semibold mb-1">Intervalo (dias) *</label>
                    <input
                      type="number"
                      min={1}
                      max={730}
                      required
                      value={customDays}
                      onChange={(e) => setCustomDays(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 font-mono-num"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold mb-1">Horário da Notificação *</label>
                    <input
                      type="time"
                      required
                      value={notifyTime}
                      onChange={(e) => setNotifyTime(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 font-mono-num"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Próxima Data de Disparo *</label>
                  <input
                    type="date"
                    required
                    value={nextTriggerDate}
                    onChange={(e) => setNextTriggerDate(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 font-mono-num"
                  />
                </div>
                {presetDays === 'custom' && (
                  <div>
                    <label className="block font-semibold mb-1">Horário da Notificação *</label>
                    <input
                      type="time"
                      required
                      value={notifyTime}
                      onChange={(e) => setNotifyTime(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 font-mono-num"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold mb-1">Observações</label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Conferir lote da vacina e estoque de seringas."
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] p-3"
                />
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
                  className="min-h-[40px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold disabled:opacity-50"
                >
                  {saving ? 'Agendando...' : 'Salvar Lembrete'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
