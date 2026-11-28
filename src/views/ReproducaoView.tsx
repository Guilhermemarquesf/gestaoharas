import React, { useMemo, useState } from 'react';
import {
  Plus,
  HeartHandshake,
  Baby,
  CheckCircle2,
  Trash2,
  X,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { HORSE_IMAGES } from '../data/seedData';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import type { PregnancyStatus, ReproductionMethod, ReproductionType } from '../types';

function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysRemaining(targetDate?: string): number | null {
  if (!targetDate) return null;
  const now = new Date();
  const target = new Date(targetDate + 'T12:00:00');
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export const ReproducaoView: React.FC = () => {
  const { reproduction, horses, saveReproduction, deleteReproduction, saveHorse, notify } = useHaras();

  const [tab, setTab] = useState<'Todos' | ReproductionType>('Todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [recordType, setRecordType] = useState<ReproductionType>('Cobertura');
  const [mareName, setMareName] = useState('');
  const [stallionName, setStallionName] = useState('');
  const [recipientMareName, setRecipientMareName] = useState('');
  const [method, setMethod] = useState<ReproductionMethod>('IA Sêmen Resfriado');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [follicleSizeMm, setFollicleSizeMm] = useState<string>('40');
  const [pregnancyStatus, setPregnancyStatus] = useState<PregnancyStatus>('Aguardando');
  const [fetalSex, setFetalSex] = useState<'Indefinido' | 'Macho' | 'Fêmea'>('Indefinido');
  const [foalName, setFoalName] = useState('');
  const [colostrumOk, setColostrumOk] = useState(true);
  const [navelCareOk, setNavelCareOk] = useState(true);
  const [autoCreateFoal, setAutoCreateFoal] = useState(true);
  const [contractBuyer, setContractBuyer] = useState('');
  const [contractValue, setContractValue] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const mares = useMemo(() => horses.filter((h) => h.sex === 'Égua'), [horses]);
  const stallions = useMemo(() => horses.filter((h) => h.sex === 'Garanhão'), [horses]);

  const filtered = useMemo(
    () => (tab === 'Todos' ? reproduction : reproduction.filter((r) => r.recordType === tab)),
    [reproduction, tab]
  );

  const pregnantMares = useMemo(
    () => reproduction.filter((r) => r.pregnancyStatus === 'Positivo' && r.expectedFoalingDate),
    [reproduction]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const mareObj = mares.find((m) => m.name === mareName);
      const stallionObj = stallions.find((s) => s.name === stallionName);

      const expectedFoalingDate =
        recordType === 'Cobertura' || recordType === 'Ultrassom'
          ? addDaysISO(eventDate, 335)
          : undefined;

      await saveReproduction({
        recordType,
        mareId: mareObj?.id,
        mareName: mareName.trim(),
        stallionId: stallionObj?.id,
        stallionName: stallionName.trim() || undefined,
        recipientMareName: recipientMareName.trim() || undefined,
        method,
        eventDate,
        follicleSizeMm: follicleSizeMm ? Number(follicleSizeMm) : undefined,
        pregnancyStatus: recordType === 'Parto' ? 'Parida' : pregnancyStatus,
        fetalSex,
        expectedFoalingDate,
        foalName: recordType === 'Parto' ? foalName.trim() : undefined,
        colostrumOk: recordType === 'Parto' ? colostrumOk : undefined,
        navelCareOk: recordType === 'Parto' ? navelCareOk : undefined,
        contractBuyer: recordType === 'VendaCobertura' ? contractBuyer.trim() : undefined,
        contractValue:
          recordType === 'VendaCobertura' && contractValue ? Number(contractValue) : undefined,
        notes: notes.trim() || undefined,
      });

      // Automatic newborn foal card creation on Parto
      if (recordType === 'Parto' && autoCreateFoal && foalName.trim()) {
        await saveHorse({
          name: foalName.trim(),
          breed: stallionObj?.breed || mareObj?.breed || 'Mangalarga Marchador',
          sex: fetalSex === 'Macho' ? 'Potro' : 'Potra',
          birthDate: eventDate,
          category: 'Venda',
          stall: 'Baia Maternidade',
          status: 'Ativo',
          photoUrl: HORSE_IMAGES.crioulo,
          sireName: stallionName.trim() || undefined,
          damName: mareName.trim() || undefined,
          paternalGrandsire: stallionObj?.sireName,
          paternalGranddam: stallionObj?.damName,
          maternalGrandsire: mareObj?.sireName,
          maternalGranddam: mareObj?.damName,
          notes: `Potro recém-nascido cadastrado automaticamente pelo módulo de Maternidade. Colostro: ${colostrumOk ? 'OK' : 'Pendente'} · Umbigo: ${navelCareOk ? 'OK' : 'Pendente'}.`,
        });
      }

      setModalOpen(false);
      setFoalName('');
      setNotes('');
      notify('Evento reprodutivo registrado com sucesso.');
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
            Reprodução & Genética
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Estação de monta, TE/ICSI, controle folicular, contagem regressiva de 335 dias e maternidade
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar Evento Reprodutivo</span>
        </button>
      </div>

      {/* Gestation Countdown Strip */}
      {pregnantMares.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {pregnantMares.map((rec) => {
            const left = daysRemaining(rec.expectedFoalingDate);
            const elapsed = left !== null ? Math.max(0, Math.min(335, 335 - left)) : 0;
            const pct = Math.round((elapsed / 335) * 100);
            return (
              <div
                key={rec.id}
                className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373]">
                      Gestação Confirmada · {rec.method || 'TE'}
                    </p>
                    <h3 className="text-base font-bold mt-0.5">{rec.mareName}</h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Garanhão: {rec.stallionName || '—'}
                      {rec.recipientMareName ? ` · Rec.: ${rec.recipientMareName}` : ''}
                    </p>
                  </div>
                  <Baby className="w-5 h-5 text-[#D4A373] shrink-0" />
                </div>

                <div className="mt-4">
                  <div className="flex justify-between text-xs tabular-nums mb-1.5">
                    <span className="font-medium">Dia {elapsed} de 335</span>
                    <span className="font-bold text-[#1B4332] dark:text-[#D4A373]">
                      {left !== null && left >= 0 ? `Faltam ${left} dias` : 'Parto iminente'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1B4332] dark:bg-[#D4A373]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] text-neutral-500 tabular-nums">
                    Previsão do parto: <strong>{rec.expectedFoalingDate}</strong> · Sexagem:{' '}
                    {rec.fetalSex || 'Indefinido'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 w-fit overflow-x-auto max-w-full no-scrollbar">
        {(['Todos', 'Cobertura', 'Ultrassom', 'Parto', 'VendaCobertura'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === t
                ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            {t === 'VendaCobertura' ? 'Venda de Coberturas' : t}
          </button>
        ))}
      </div>

      {/* Records List */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] divide-y divide-neutral-100 dark:divide-neutral-800">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">
            Nenhum registro reprodutivo nesta categoria.
          </div>
        ) : (
          filtered.map((rec) => (
            <div
              key={rec.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="font-semibold text-[#1B4332] dark:text-[#D4A373]">
                    {rec.recordType === 'VendaCobertura' ? 'Contrato de Cobertura' : rec.recordType}
                  </span>
                  <span>·</span>
                  <span className="font-mono-num">{rec.eventDate}</span>
                  {rec.method && (
                    <>
                      <span>·</span>
                      <span>{rec.method}</span>
                    </>
                  )}
                  <span>·</span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                    {rec.pregnancyStatus}
                  </span>
                </div>

                <h3 className="text-base font-bold">
                  {rec.mareName}
                  {rec.stallionName ? ` × ${rec.stallionName}` : ''}
                </h3>

                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  {rec.follicleSizeMm ? `Folículo: ${rec.follicleSizeMm}mm · ` : ''}
                  {rec.recipientMareName ? `Receptora: ${rec.recipientMareName} · ` : ''}
                  {rec.foalName ? `Potro nascido: ${rec.foalName} · ` : ''}
                  {rec.contractBuyer ? `Comprador: ${rec.contractBuyer} · ` : ''}
                  {rec.notes || ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {rec.pregnancyStatus === 'Aguardando' && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await saveReproduction({
                          ...rec,
                          pregnancyStatus: 'Positivo',
                          expectedFoalingDate: addDaysISO(rec.eventDate, 335),
                        });
                        notify(`Prenhez confirmada para ${rec.mareName}.`);
                      } catch (err) {
                        notify(parseFriendlyFirestoreError(err), 'error');
                      }
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirmar Prenhez</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await deleteReproduction(rec.id);
                      notify('Registro reprodutivo removido.');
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

      {/* Create Reproduction Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <HeartHandshake className="w-5 h-5 text-[#1B4332] dark:text-[#D4A373]" />
                <h2 className="text-lg font-bold">Novo Registro Reprodutivo</h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Tipo de Evento</label>
                  <select
                    value={recordType}
                    onChange={(e) => setRecordType(e.target.value as ReproductionType)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  >
                    <option value="Cobertura">Cobertura / Inseminação / TE</option>
                    <option value="Ultrassom">Controle Folicular & Ultrassom</option>
                    <option value="Parto">Parto & Maternidade</option>
                    <option value="VendaCobertura">Venda de Cobertura / Embrião</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Data do Evento</label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Matriz / Doadora *</label>
                  <input
                    type="text"
                    required
                    list="mares-list"
                    value={mareName}
                    onChange={(e) => setMareName(e.target.value)}
                    placeholder="Nome da égua"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                  <datalist id="mares-list">
                    {mares.map((m) => (
                      <option key={m.id} value={m.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Garanhão</label>
                  <input
                    type="text"
                    list="stallions-list"
                    value={stallionName}
                    onChange={(e) => setStallionName(e.target.value)}
                    placeholder="Nome do garanhão"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                  <datalist id="stallions-list">
                    {stallions.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Método</label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as ReproductionMethod)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  >
                    <option value="Monta Natural">Monta Natural</option>
                    <option value="IA Sêmen Fresco">IA Sêmen Fresco</option>
                    <option value="IA Sêmen Resfriado">IA Sêmen Resfriado</option>
                    <option value="IA Sêmen Congelado">IA Sêmen Congelado</option>
                    <option value="TE / ICSI">TE / ICSI</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Égua Receptora (para TE/ICSI)
                  </label>
                  <input
                    type="text"
                    value={recipientMareName}
                    onChange={(e) => setRecipientMareName(e.target.value)}
                    placeholder="Opcional"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                </div>
              </div>

              {recordType !== 'Parto' && recordType !== 'VendaCobertura' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Folículo (mm)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={follicleSizeMm}
                      onChange={(e) => setFollicleSizeMm(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Diagnóstico Prenhez</label>
                    <select
                      value={pregnancyStatus}
                      onChange={(e) => setPregnancyStatus(e.target.value as PregnancyStatus)}
                      className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                    >
                      <option value="Aguardando">Aguardando D14</option>
                      <option value="Positivo">Positivo (Prenha)</option>
                      <option value="Negativo">Negativo (Vazia)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Sexagem Fetal</label>
                    <select
                      value={fetalSex}
                      onChange={(e) =>
                        setFetalSex(e.target.value as 'Indefinido' | 'Macho' | 'Fêmea')
                      }
                      className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                    >
                      <option value="Indefinido">Indefinido</option>
                      <option value="Macho">Macho</option>
                      <option value="Fêmea">Fêmea</option>
                    </select>
                  </div>
                </div>
              )}

              {recordType === 'Parto' && (
                <div className="space-y-3 rounded-xl border border-[#D4A373]/40 bg-[#D4A373]/10 p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Nome do Potro(a) Recém-Nascido *
                      </label>
                      <input
                        type="text"
                        required
                        value={foalName}
                        onChange={(e) => setFoalName(e.target.value)}
                        placeholder="Ex: Relâmpago da Serra"
                        className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D1411] px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Sexo do Potro</label>
                      <select
                        value={fetalSex}
                        onChange={(e) =>
                          setFetalSex(e.target.value as 'Indefinido' | 'Macho' | 'Fêmea')
                        }
                        className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D1411] px-3 text-xs"
                      >
                        <option value="Fêmea">Fêmea (Potra)</option>
                        <option value="Macho">Macho (Potro)</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={colostrumOk}
                        onChange={(e) => setColostrumOk(e.target.checked)}
                      />
                      <span>Colostro ingerido (1ª mamada)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={navelCareOk}
                        onChange={(e) => setNavelCareOk(e.target.checked)}
                      />
                      <span>Cura de umbigo realizada</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#1B4332] dark:text-[#D4A373]">
                      <input
                        type="checkbox"
                        checked={autoCreateFoal}
                        onChange={(e) => setAutoCreateFoal(e.target.checked)}
                      />
                      <span>Criar ficha do potro automaticamente no Plantel</span>
                    </label>
                  </div>
                </div>
              )}

              {recordType === 'VendaCobertura' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Comprador / Haras</label>
                    <input
                      type="text"
                      value={contractBuyer}
                      onChange={(e) => setContractBuyer(e.target.value)}
                      className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Valor do Contrato (R$)</label>
                    <input
                      type="number"
                      min={0}
                      value={contractValue}
                      onChange={(e) => setContractValue(e.target.value)}
                      className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">Observações Veterinárias</label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] p-3 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold"
                >
                  {saving ? 'Salvando...' : 'Salvar Registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
