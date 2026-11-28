import React, { useMemo, useState } from 'react';
import { Plus, Trophy, Calendar, Trash2, X, Pencil } from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import type { TrainingEvent } from '../types';

function formatBRL(val?: number): string {
  if (!val) return 'R$ 0';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

function formatEventDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return value || '—';
  return new Intl.DateTimeFormat('pt-BR').format(new Date(year, month - 1, day));
}

function formatEventPeriod(event: TrainingEvent): string {
  const start = event.periodStart || event.eventDate;
  const end = event.periodEnd;
  if (!end || end === start) return formatEventDate(start);
  return `${formatEventDate(start)} – ${formatEventDate(end)}`;
}

function formatCityUf(event: TrainingEvent): string {
  return [event.city, event.state].filter(Boolean).join(' / ');
}

export const TreinamentoView: React.FC = () => {
  const { training, horses, saveTraining, deleteTraining, notify } = useHaras();

  const [filterKind, setFilterKind] = useState<'Todos' | 'Treino' | 'Prova / Exposição'>('Todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [horseId, setHorseId] = useState('');
  const [kind, setKind] = useState<'Treino' | 'Prova / Exposição'>('Treino');
  const [title, setTitle] = useState('');
  const [trainer, setTrainer] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [location, setLocation] = useState('');
  const [discipline, setDiscipline] = useState('');
  const [march, setMarch] = useState('');
  const [judgeCount, setJudgeCount] = useState('');
  const [placement, setPlacement] = useState('');
  const [travelCost, setTravelCost] = useState('');
  const [entryFee, setEntryFee] = useState('');
  const [progressScore, setProgressScore] = useState('8.5');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(
    () =>
      (filterKind === 'Todos' ? training : training.filter((t) => t.kind === filterKind))
        .slice()
        .sort((a, b) =>
          (a.periodStart || a.eventDate).localeCompare(b.periodStart || b.eventDate)
        ),
    [training, filterKind]
  );

  const openNewEvent = () => {
    setEditingId(null);
    setHorseId(horses[0]?.id || '');
    setKind('Treino');
    setTitle('');
    setTrainer('');
    setEventDate(new Date().toISOString().slice(0, 10));
    setPeriodEnd('');
    setCity('');
    setState('');
    setLocation('');
    setDiscipline('');
    setMarch('');
    setJudgeCount('');
    setPlacement('');
    setTravelCost('');
    setEntryFee('');
    setProgressScore('8.5');
    setNotes('');
    setModalOpen(true);
  };

  const openEditEvent = (event: TrainingEvent) => {
    setEditingId(event.id);
    setHorseId(event.horseId);
    setKind(event.kind);
    setTitle(event.title);
    setTrainer(event.trainer || '');
    setEventDate(event.periodStart || event.eventDate);
    setPeriodEnd(event.periodEnd || '');
    setCity(event.city || '');
    setState(event.state || '');
    setLocation(event.location || '');
    setDiscipline(event.discipline || '');
    setMarch(event.march || '');
    setJudgeCount(event.judgeCount === undefined ? '' : String(event.judgeCount));
    setPlacement(event.placement || '');
    setTravelCost(event.travelCost === undefined ? '' : String(event.travelCost));
    setEntryFee(event.entryFee === undefined ? '' : String(event.entryFee));
    setProgressScore(event.progressScore === undefined ? '' : String(event.progressScore));
    setNotes(event.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = horses.find((item) => item.id === horseId) || horses[0];
    if (!h) {
      notify('Cadastre pelo menos um cavalo no plantel antes de agendar um treino.', 'error');
      return;
    }
    if (periodEnd && periodEnd < eventDate) {
      notify('A data final do período não pode ser anterior à data inicial.', 'error');
      return;
    }
    const normalizedState = state.trim().toUpperCase();
    if (normalizedState && !/^[A-Z]{2}$/.test(normalizedState)) {
      notify('Informe a UF com duas letras.', 'error');
      return;
    }
    const parsedJudgeCount = judgeCount ? Number(judgeCount) : undefined;
    if (
      parsedJudgeCount !== undefined &&
      (!Number.isInteger(parsedJudgeCount) || parsedJudgeCount < 1 || parsedJudgeCount > 100)
    ) {
      notify('A quantidade de julgadores deve ser um número inteiro entre 1 e 100.', 'error');
      return;
    }

    setSaving(true);
    try {
      await saveTraining({
        id: editingId || undefined,
        horseId: h.id,
        horseName: h.name,
        kind,
        title: title.trim(),
        trainer: trainer.trim() || undefined,
        eventDate,
        periodStart: eventDate,
        periodEnd,
        city: city.trim(),
        state: normalizedState,
        location: location.trim() || undefined,
        discipline: discipline.trim() || undefined,
        march: march.trim(),
        judgeCount: parsedJudgeCount,
        placement: placement.trim() || undefined,
        travelCost: travelCost ? Number(travelCost) : undefined,
        entryFee: entryFee ? Number(entryFee) : undefined,
        progressScore: progressScore ? Number(progressScore) : undefined,
        notes: notes.trim() || undefined,
      });

      setModalOpen(false);
      notify(editingId ? 'Evento esportivo atualizado.' : 'Evento esportivo salvo na agenda.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTraining(id);
      notify('Evento removido.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Treinamento, Provas & Competições
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Agenda técnica por cavalo e treinador, inscrições em exposições, custos de viagem e resultados
          </p>
        </div>

        <button
          type="button"
          onClick={openNewEvent}
          className="min-h-[44px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Adicionar evento</span>
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 w-fit max-w-full overflow-x-auto no-scrollbar">
        {(['Todos', 'Treino', 'Prova / Exposição'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilterKind(k)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              filterKind === k
                ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            {k}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
          Nenhum treino ou competição encontrado.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#141F1A]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-xs">
              <thead className="bg-neutral-50 text-neutral-500 dark:bg-[#0D1411] dark:text-neutral-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Evento</th>
                  <th className="px-4 py-3 font-semibold">Período</th>
                  <th className="px-4 py-3 font-semibold">Cidade/UF</th>
                  <th className="px-4 py-3 font-semibold">Premiação</th>
                  <th className="px-4 py-3 font-semibold">Marcha</th>
                  <th className="px-4 py-3 font-semibold">Qtde julg.</th>
                  <th className="px-4 py-3 font-semibold">Outras informações</th>
                  <th className="px-4 py-3 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {filtered.map((ev) => (
                  <tr key={ev.id} className="align-top">
                    <td className="px-4 py-3">
                      <span className="mb-1 inline-flex items-center gap-1 font-semibold text-[#1B4332] dark:text-[#D4A373]">
                        {ev.kind === 'Prova / Exposição' ? (
                          <Trophy className="h-3.5 w-3.5" />
                        ) : (
                          <Calendar className="h-3.5 w-3.5" />
                        )}
                        {ev.kind}
                      </span>
                      <div className="max-w-[220px] break-words font-bold text-neutral-900 dark:text-neutral-100">
                        {ev.title}
                      </div>
                      <div className="mt-1 text-[10px] text-neutral-500">{ev.horseName}</div>
                      {ev.discipline && (
                        <div className="mt-1 text-[10px] text-neutral-500">{ev.discipline}</div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono-num">
                      {formatEventPeriod(ev)}
                    </td>
                    <td className="max-w-[180px] break-words px-4 py-3">
                      <div>{formatCityUf(ev) || ev.location || '—'}</div>
                      {ev.location && formatCityUf(ev) && (
                        <div className="mt-1 text-[10px] text-neutral-500">{ev.location}</div>
                      )}
                    </td>
                    <td className="max-w-[180px] break-words px-4 py-3">
                      {ev.placement || '—'}
                    </td>
                    <td className="max-w-[160px] break-words px-4 py-3">
                      {ev.march || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      {ev.judgeCount ?? '—'}
                    </td>
                    <td className="max-w-[240px] break-words px-4 py-3 text-neutral-500">
                      {ev.trainer && <div>{ev.trainer}</div>}
                      {ev.progressScore !== undefined && (
                        <div>Evolução: {ev.progressScore}/10</div>
                      )}
                      {(ev.entryFee || ev.travelCost) ? (
                        <div>
                          Custos: {formatBRL((ev.entryFee || 0) + (ev.travelCost || 0))}
                        </div>
                      ) : null}
                      {ev.notes && <div className="mt-1">{ev.notes}</div>}
                      {!ev.trainer && ev.progressScore === undefined && !ev.entryFee && !ev.travelCost && !ev.notes && '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditEvent(ev)}
                          aria-label={`Editar ${ev.title}`}
                          className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-[#1B4332] dark:hover:bg-neutral-800 dark:hover:text-[#D4A373]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(ev.id)}
                          aria-label={`Excluir ${ev.title}`}
                          className="rounded-lg p-2 text-neutral-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">
                {editingId ? 'Editar evento esportivo' : 'Novo Treino ou Competição'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5 text-neutral-500" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Animal *</label>
                  <select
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
                  <label className="block font-semibold mb-1">Tipo</label>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as 'Treino' | 'Prova / Exposição')}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Treino">Treino</option>
                    <option value="Prova / Exposição">Prova / Exposição</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Título *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Período · início *</label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Período · fim</label>
                  <input
                    type="date"
                    min={eventDate}
                    value={periodEnd}
                    onChange={(e) => setPeriodEnd(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Cidade</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Cidade"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">UF</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={state}
                    onChange={(e) => setState(e.target.value.toUpperCase())}
                    placeholder="SP"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Local / recinto</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Nome da pista, parque ou recinto"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Treinador / Cavaleiro</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={trainer}
                    onChange={(e) => setTrainer(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Modalidade</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={discipline}
                    onChange={(e) => setDiscipline(e.target.value)}
                    placeholder="Salto, Três Tambores..."
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Marcha</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={march}
                    onChange={(e) => setMarch(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Qtde julgadores</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={judgeCount}
                    onChange={(e) => setJudgeCount(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Nota Evolução (0-10)</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step="0.1"
                    value={progressScore}
                    onChange={(e) => setProgressScore(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Inscrição (R$)</label>
                  <input
                    type="number"
                    min={0}
                    value={entryFee}
                    onChange={(e) => setEntryFee(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Viagem (R$)</label>
                  <input
                    type="number"
                    min={0}
                    value={travelCost}
                    onChange={(e) => setTravelCost(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Premiação / colocação / resultado</label>
                <input
                  type="text"
                  value={placement}
                  onChange={(e) => setPlacement(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Observações Técnicas</label>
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
                  className="min-h-[40px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold disabled:opacity-50"
                >
                  {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
