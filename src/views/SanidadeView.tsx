import React, { useMemo, useState } from 'react';
import {
  Plus,
  FileDown,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  X,
  MessageCircle,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { SanidadeReport7Days } from '../components/SanidadeReport7Days';
import { SanidadeRemindersPanel } from '../components/SanidadeRemindersPanel';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import { exportHealthPdf } from '../utils/pdfExport';
import { sendHealthWhatsApp } from '../utils/whatsapp';
import type { HealthCategory, HealthStatus } from '../types';

export const SanidadeView: React.FC = () => {
  const { health, horses, activeHaras, saveHealth, deleteHealth, notify } = useHaras();

  const [catFilter, setCatFilter] = useState<'Todos' | HealthCategory>('Todos');
  const [modalOpen, setModalOpen] = useState(false);

  const [horseId, setHorseId] = useState('');
  const [category, setCategory] = useState<HealthCategory>('Vacina');
  const [title, setTitle] = useState('');
  const [activeIngredient, setActiveIngredient] = useState('');
  const [professionalName, setProfessionalName] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [nextDueDate, setNextDueDate] = useState('');
  const [withdrawalDays, setWithdrawalDays] = useState('0');
  const [cost, setCost] = useState('');
  const [status, setStatus] = useState<HealthStatus>('Em dia');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(
    () => (catFilter === 'Todos' ? health : health.filter((h) => h.category === catFilter)),
    [health, catFilter]
  );

  const attentionCount = useMemo(
    () => health.filter((h) => h.status === 'Atenção' || h.status === 'Vencido').length,
    [health]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetHorse = horses.find((h) => h.id === horseId) || horses[0];
    if (!targetHorse) {
      notify('Cadastre ao menos um cavalo no Plantel antes de registrar.', 'error');
      return;
    }

    setSaving(true);
    try {
      await saveHealth({
        horseId: targetHorse.id,
        horseName: targetHorse.name,
        category,
        title: title.trim(),
        activeIngredient: activeIngredient.trim() || undefined,
        professionalName: professionalName.trim() || undefined,
        eventDate,
        nextDueDate: nextDueDate || undefined,
        withdrawalDays: withdrawalDays ? Number(withdrawalDays) : undefined,
        cost: cost ? Number(cost) : undefined,
        status,
        notes: notes.trim() || undefined,
      });

      setModalOpen(false);
      setTitle('');
      setActiveIngredient('');
      setNotes('');
      notify('Procedimento sanitário registrado.');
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
            Sanidade, Veterinária & Ferrageamento
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Vacinas, vermifugação com rotação de ativo, exames AIE/Mormo (60 dias), carência de provas e cascos
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportHealthPdf(activeHaras, health);
              notify('Relatório sanitário PDF gerado.');
            }}
            className="min-h-[42px] px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            <span>Relatório PDF</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setHorseId(horses[0]?.id || '');
              setModalOpen(true);
            }}
            className="min-h-[42px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Procedimento</span>
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      {attentionCount > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{attentionCount} procedimento(s)</strong> exigem atenção (AIE/Mormo, reforço vacinal ou retorno de ferrageamento).
            </span>
          </div>
        </div>
      )}

      {/* Consolidated 7-Day Report & Intervention Frequency Chart */}
      <SanidadeReport7Days
        records={health}
        haras={activeHaras}
        onExported={() => notify('Relatório consolidado dos últimos 7 dias gerado.')}
      />

      {/* Recurring Health Reminders & Browser Notifications */}
      <SanidadeRemindersPanel />

      {/* Category Filter */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 w-fit overflow-x-auto max-w-full no-scrollbar">
        {(['Todos', 'Vacina', 'Vermífugo', 'Exame AIE/Mormo', 'Clínico', 'Ferrageamento'] as const).map(
          (cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                catFilter === cat
                  ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {cat}
            </button>
          )
        )}
      </div>

      {/* Health Records Table / List */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] divide-y divide-neutral-100 dark:divide-neutral-800">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">
            Nenhum registro sanitário nesta categoria.
          </div>
        ) : (
          filtered.map((rec) => (
            <div
              key={rec.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`font-semibold ${
                      rec.status === 'Vencido'
                        ? 'text-red-600 dark:text-red-400'
                        : rec.status === 'Atenção'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#1B4332] dark:text-emerald-400'
                    }`}
                  >
                    {rec.status}
                  </span>
                  <span className="text-neutral-400">·</span>
                  <span className="text-neutral-500 dark:text-neutral-400">{rec.category}</span>
                  <span className="text-neutral-400">·</span>
                  <span className="font-mono-num text-neutral-500 dark:text-neutral-400">
                    Aplicado em {rec.eventDate}
                  </span>
                  {rec.nextDueDate && (
                    <>
                      <span className="text-neutral-400">·</span>
                      <span className="font-mono-num font-medium text-neutral-700 dark:text-neutral-300">
                        Próx. retorno: {rec.nextDueDate}
                      </span>
                    </>
                  )}
                </div>

                <h3 className="text-base font-bold">
                  {rec.horseName} — {rec.title}
                </h3>

                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  {rec.professionalName ? `Profissional: ${rec.professionalName} · ` : ''}
                  {rec.activeIngredient ? `Princípio Ativo: ${rec.activeIngredient} · ` : ''}
                  {rec.withdrawalDays ? `Carência prova: ${rec.withdrawalDays} dias · ` : ''}
                  {rec.notes || ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => sendHealthWhatsApp(activeHaras.name, rec)}
                  title="Enviar resumo para o veterinário ou equipe no WhatsApp"
                  className="min-h-[36px] px-3 rounded-lg bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600/25 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
                {(rec.status === 'Atenção' || rec.status === 'Vencido') && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await saveHealth({ ...rec, status: 'Em dia' });
                        notify('Procedimento marcado como Em dia.');
                      } catch (err) {
                        notify(parseFriendlyFirestoreError(err), 'error');
                      }
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Marcar Em Dia</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await deleteHealth(rec.id);
                      notify('Registro sanitário removido.');
                    } catch (err) {
                      notify(parseFriendlyFirestoreError(err), 'error');
                    }
                  }}
                  aria-label="Excluir registro"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* New Health Procedure Modal */}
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
              <h2 className="text-lg font-bold">Registrar Procedimento Sanitário</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Animal *</label>
                  <select
                    required
                    value={horseId}
                    onChange={(e) => setHorseId(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    {horses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Categoria</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as HealthCategory)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Vacina">Vacina</option>
                    <option value="Vermífugo">Vermífugo</option>
                    <option value="Exame AIE/Mormo">Exame AIE/Mormo</option>
                    <option value="Clínico">Prontuário Clínico</option>
                    <option value="Ferrageamento">Ferrageamento / Casqueamento</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Procedimento / Vacina / Exame *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Raiva, Influenza, AIE+Mormo ou Ferrageamento"
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Princípio Ativo (se aplicável)</label>
                  <input
                    type="text"
                    value={activeIngredient}
                    onChange={(e) => setActiveIngredient(e.target.value)}
                    placeholder="Ex: Ivermectina, Fenilbutazona"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Veterinário / Ferrador</label>
                  <input
                    type="text"
                    value={professionalName}
                    onChange={(e) => setProfessionalName(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Próximo Vencimento</label>
                  <input
                    type="date"
                    value={nextDueDate}
                    onChange={(e) => setNextDueDate(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Carência Prova (dias)</label>
                  <input
                    type="number"
                    min={0}
                    value={withdrawalDays}
                    onChange={(e) => setWithdrawalDays(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as HealthStatus)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Em dia">Em dia</option>
                    <option value="Atenção">Atenção</option>
                    <option value="Vencido">Vencido</option>
                    <option value="Concluído">Concluído</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Custo (R$)</label>
                  <input
                    type="number"
                    min={0}
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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
                  className="min-h-[40px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold disabled:opacity-60"
                >
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
