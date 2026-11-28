import React, { useMemo, useState } from 'react';
import { Plus, Trophy, Calendar, Trash2, X } from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { parseFriendlyFirestoreError } from '../lib/firebase';

function formatBRL(val?: number): string {
  if (!val) return 'R$ 0';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

export const TreinamentoView: React.FC = () => {
  const { training, horses, saveTraining, deleteTraining, notify } = useHaras();

  const [filterKind, setFilterKind] = useState<'Todos' | 'Treino' | 'Prova / Exposição'>('Todos');
  const [modalOpen, setModalOpen] = useState(false);

  const [horseId, setHorseId] = useState('');
  const [kind, setKind] = useState<'Treino' | 'Prova / Exposição'>('Treino');
  const [title, setTitle] = useState('');
  const [trainer, setTrainer] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('');
  const [discipline, setDiscipline] = useState('');
  const [placement, setPlacement] = useState('');
  const [travelCost, setTravelCost] = useState('');
  const [entryFee, setEntryFee] = useState('');
  const [progressScore, setProgressScore] = useState('8.5');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(
    () => (filterKind === 'Todos' ? training : training.filter((t) => t.kind === filterKind)),
    [training, filterKind]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = horses.find((item) => item.id === horseId) || horses[0];
    if (!h) {
      notify('Cadastre pelo menos um cavalo no plantel antes de agendar um treino.', 'error');
      return;
    }

    setSaving(true);
    try {
      await saveTraining({
        horseId: h.id,
        horseName: h.name,
        kind,
        title: title.trim(),
        trainer: trainer.trim() || undefined,
        eventDate,
        location: location.trim() || undefined,
        discipline: discipline.trim() || undefined,
        placement: placement.trim() || undefined,
        travelCost: travelCost ? Number(travelCost) : undefined,
        entryFee: entryFee ? Number(entryFee) : undefined,
        progressScore: progressScore ? Number(progressScore) : undefined,
        notes: notes.trim() || undefined,
      });

      setModalOpen(false);
      setTitle('');
      setPlacement('');
      setNotes('');
      notify('Evento esportivo salvo na agenda.');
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
          onClick={() => {
            setHorseId(horses[0]?.id || '');
            setModalOpen(true);
          }}
          className="min-h-[44px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Agendar Treino / Prova</span>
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
          Nenhum treino ou competição agendado ainda.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((ev) => (
            <div
              key={ev.id}
              className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="font-semibold text-[#1B4332] dark:text-[#D4A373] inline-flex items-center gap-1.5">
                    {ev.kind === 'Prova / Exposição' ? (
                      <Trophy className="w-3.5 h-3.5" />
                    ) : (
                      <Calendar className="w-3.5 h-3.5" />
                    )}
                    {ev.kind}
                  </span>
                  <span className="font-mono-num">{ev.eventDate}</span>
                </div>

                <h3 className="text-base font-bold">
                  {ev.horseName} · {ev.title}
                </h3>

                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  {ev.discipline ? `${ev.discipline} · ` : ''}
                  {ev.trainer ? `Treinador: ${ev.trainer} · ` : ''}
                  {ev.location || 'Pista do Haras'}
                </p>

                {(ev.placement || ev.progressScore || ev.entryFee || ev.travelCost) && (
                  <p className="text-xs tabular-nums text-neutral-700 dark:text-neutral-200 pt-1">
                    {ev.placement ? `Resultado: ${ev.placement} · ` : ''}
                    {ev.progressScore !== undefined ? `Evolução técnica: ${ev.progressScore}/10 · ` : ''}
                    {ev.entryFee || ev.travelCost
                      ? `Custo evento: ${formatBRL((ev.entryFee || 0) + (ev.travelCost || 0))}`
                      : ''}
                  </p>
                )}

                {ev.notes && (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 pt-1">{ev.notes}</p>
                )}
              </div>

              <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleDelete(ev.id)}
                  aria-label="Excluir evento"
                  className="text-xs text-neutral-400 hover:text-red-600 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir</span>
                </button>
              </div>
            </div>
          ))}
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
              <h2 className="text-lg font-bold">Novo Treino ou Competição</h2>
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Treinador / Cavaleiro</label>
                  <input
                    type="text"
                    value={trainer}
                    onChange={(e) => setTrainer(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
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
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Modalidade</label>
                  <input
                    type="text"
                    value={discipline}
                    onChange={(e) => setDiscipline(e.target.value)}
                    placeholder="Marcha, Salto, Três Tambores..."
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Local</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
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
                <label className="block font-semibold mb-1">Colocação / Resultado</label>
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
