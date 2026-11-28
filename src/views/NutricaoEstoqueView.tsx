import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Plus,
  QrCode,
  Printer,
  AlertTriangle,
  Package,
  Wheat,
  Trash2,
  X,
  MessageCircle,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import { sendInventoryRestockWhatsApp } from '../utils/whatsapp';
import type { InventoryCategory } from '../types';

export const NutricaoEstoqueView: React.FC = () => {
  const {
    nutrition,
    inventory,
    horses,
    activeHaras,
    saveNutrition,
    deleteNutrition,
    saveInventory,
    deleteInventory,
    notify,
  } = useHaras();

  const [tab, setTab] = useState<'dietas' | 'estoque'>('dietas');
  const [qrPlan, setQrPlan] = useState<(typeof nutrition)[0] | null>(null);
  const [dietModal, setDietModal] = useState(false);
  const [invModal, setInvModal] = useState(false);

  // Diet form state
  const [horseId, setHorseId] = useState('');
  const [stall, setStall] = useState('');
  const [feedType, setFeedType] = useState('');
  const [feedKgPerDay, setFeedKgPerDay] = useState('5');
  const [hayType, setHayType] = useState('Feno Tifton 85');
  const [hayKgPerDay, setHayKgPerDay] = useState('8');
  const [supplements, setSupplements] = useState('');
  const [feedingTimes, setFeedingTimes] = useState('06:00 · 12:00 · 18:00');
  const [medicationAlert, setMedicationAlert] = useState('');

  // Inventory form state
  const [invName, setInvName] = useState('');
  const [invCategory, setInvCategory] = useState<InventoryCategory>('Ração');
  const [invUnit, setInvUnit] = useState('kg');
  const [invQty, setInvQty] = useState('500');
  const [invMin, setInvMin] = useState('200');
  const [invDaily, setInvDaily] = useState('20');
  const [invSupplier, setInvSupplier] = useState('');
  const [savingDiet, setSavingDiet] = useState(false);
  const [savingInv, setSavingInv] = useState(false);

  const handleSaveDiet = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = horses.find((item) => item.id === horseId) || horses[0];
    if (!h) {
      notify('Cadastre ao menos um cavalo no Plantel antes de criar uma dieta.', 'error');
      return;
    }
    setSavingDiet(true);
    try {
      await saveNutrition({
        horseId: h.id,
        horseName: h.name,
        stall: stall.trim() || h.stall || 'Baia',
        feedType: feedType.trim(),
        feedKgPerDay: Number(feedKgPerDay) || 0,
        hayType: hayType.trim() || undefined,
        hayKgPerDay: hayKgPerDay ? Number(hayKgPerDay) : undefined,
        supplements: supplements.trim() || undefined,
        feedingTimes: feedingTimes.trim() || undefined,
        medicationAlert: medicationAlert.trim() || undefined,
      });
      setDietModal(false);
      setFeedType('');
      setSupplements('');
      setMedicationAlert('');
      notify('Dieta de baia salva.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setSavingDiet(false);
    }
  };

  const handleSaveInv = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInv(true);
    try {
      await saveInventory({
        name: invName.trim(),
        category: invCategory,
        unit: invUnit.trim() || 'un',
        quantity: Number(invQty) || 0,
        minQuantity: Number(invMin) || 0,
        dailyConsumption: invDaily ? Number(invDaily) : undefined,
        supplier: invSupplier.trim() || undefined,
      });
      setInvModal(false);
      setInvName('');
      setInvSupplier('');
      notify('Item adicionado ao almoxarifado.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setSavingInv(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Nutrição por Baia & Almoxarifado
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Dietas individualizadas com QR Code na porta da baia e controle de estoque com alerta mínimo
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (tab === 'dietas') {
              const first = horses[0];
              setHorseId(first?.id || '');
              setStall(first?.stall || 'Baia 01');
              setDietModal(true);
            } else {
              setInvModal(true);
            }
          }}
          className="min-h-[44px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{tab === 'dietas' ? 'Nova Dieta de Baia' : 'Novo Item no Estoque'}</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 w-fit max-w-full overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setTab('dietas')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            tab === 'dietas'
              ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <Wheat className="w-3.5 h-3.5" />
          <span>Dietas & QR das Baias</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('estoque')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            tab === 'estoque'
              ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>Almoxarifado</span>
        </button>
      </div>

      {tab === 'dietas' ? (
        nutrition.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
            Nenhuma dieta de baia cadastrada ainda. Clique em &ldquo;Nova Dieta de Baia&rdquo; para criar.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {nutrition.map((plan) => (
            <div
              key={plan.id}
              className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373]">
                    {plan.stall}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQrPlan(plan)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>QR da Baia</span>
                  </button>
                </div>

                <h3 className="text-lg font-bold">{plan.horseName}</h3>

                <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                  <div>
                    <p className="text-neutral-400">Ração / Concentrado</p>
                    <p className="font-semibold mt-0.5">
                      {plan.feedType} ·{' '}
                      <span className="font-mono-num">{plan.feedKgPerDay} kg/dia</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-neutral-400">Feno / Volumoso</p>
                    <p className="font-semibold mt-0.5">
                      {plan.hayType || '—'} ·{' '}
                      <span className="font-mono-num">
                        {plan.hayKgPerDay ? `${plan.hayKgPerDay} kg/dia` : '—'}
                      </span>
                    </p>
                  </div>
                </div>

                {plan.supplements && (
                  <p className="text-xs text-neutral-600 dark:text-neutral-300">
                    <span className="text-neutral-400">Suplementos:</span> {plan.supplements}
                  </p>
                )}
                {plan.feedingTimes && (
                  <p className="text-xs font-mono-num text-neutral-600 dark:text-neutral-300">
                    <span className="text-neutral-400 font-sans">Horários:</span> {plan.feedingTimes}
                  </p>
                )}
                {plan.medicationAlert && (
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-300 pt-1">
                    Aviso ao tratador: {plan.medicationAlert}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await deleteNutrition(plan.id);
                      notify('Dieta removida.');
                    } catch (err) {
                      notify(parseFriendlyFirestoreError(err), 'error');
                    }
                  }}
                  className="text-xs text-neutral-400 hover:text-red-600 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover</span>
                </button>
              </div>
            </div>
          ))}
        </div>
        )
      ) : (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] divide-y divide-neutral-100 dark:divide-neutral-800">
          {inventory.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
              Nenhum item cadastrado no almoxarifado ainda. Clique em &ldquo;Novo Item no Estoque&rdquo; para começar.
            </div>
          ) : (
          inventory.map((item) => {
            const isLow = item.quantity <= item.minQuantity;
            const daysLeft =
              item.dailyConsumption && item.dailyConsumption > 0
                ? Math.floor(item.quantity / item.dailyConsumption)
                : null;
            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[#1B4332] dark:text-[#D4A373]">
                      {item.category}
                    </span>
                    {isLow && (
                      <>
                        <span className="text-neutral-400">·</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Reposição Urgente
                        </span>
                      </>
                    )}
                    {item.supplier && (
                      <>
                        <span className="text-neutral-400">·</span>
                        <span className="text-neutral-500">{item.supplier}</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-bold">{item.name}</h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                    Saldo atual:{' '}
                    <strong className="text-neutral-900 dark:text-neutral-100">
                      {item.quantity} {item.unit}
                    </strong>{' '}
                    · Mínimo: {item.minQuantity} {item.unit}
                    {daysLeft !== null ? ` · Autonomia estimada: ${daysLeft} dias` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => sendInventoryRestockWhatsApp(activeHaras.name, item)}
                    title="Pedir cotação ou reposição pelo WhatsApp"
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                      isLow
                        ? 'bg-emerald-600 text-white hover:opacity-95'
                        : 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600/25'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{isLow ? 'Pedir no WhatsApp' : 'WhatsApp'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await saveInventory({
                          ...item,
                          quantity: Math.max(0, item.quantity - (item.dailyConsumption || 1)),
                        });
                        notify(`Baixa diária registrada em ${item.name}.`);
                      } catch (err) {
                        notify(parseFriendlyFirestoreError(err), 'error');
                      }
                    }}
                    className="min-h-[36px] px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
                  >
                    - Baixa Diária
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await saveInventory({
                          ...item,
                          quantity: item.quantity + (item.minQuantity || 10),
                        });
                        notify(`Reposição registrada em ${item.name}.`);
                      } catch (err) {
                        notify(parseFriendlyFirestoreError(err), 'error');
                      }
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-[#1B4332]/10 dark:bg-[#D4A373]/15 text-[#1B4332] dark:text-[#D4A373] text-xs font-semibold whitespace-nowrap"
                  >
                    + Repor
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await deleteInventory(item.id);
                        notify('Item removido do almoxarifado.');
                      } catch (err) {
                        notify(parseFriendlyFirestoreError(err), 'error');
                      }
                    }}
                    aria-label="Excluir item"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
          )}
        </div>
      )}

      {/* QR Code Stall Sheet Modal */}
      {qrPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setQrPlan(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373]">
              Ficha de Manejo · {activeHaras.name}
            </p>
            <h3 className="mt-1 text-xl font-bold">{qrPlan.horseName}</h3>
            <p className="text-xs text-neutral-500">{qrPlan.stall}</p>

            <div className="my-5 inline-flex p-4 rounded-2xl bg-white border border-neutral-200">
              <QRCodeSVG
                value={`${window.location.origin}/?baia=${qrPlan.horseId}`}
                size={180}
                fgColor="#1B4332"
              />
            </div>

            <div className="text-left rounded-xl bg-neutral-50 dark:bg-[#0D1411] p-3 text-xs space-y-1">
              <p>
                <strong>Ração:</strong> {qrPlan.feedType} ({qrPlan.feedKgPerDay} kg/dia)
              </p>
              <p>
                <strong>Horários:</strong> {qrPlan.feedingTimes || 'Padrão'}
              </p>
              {qrPlan.medicationAlert && (
                <p className="text-amber-700 dark:text-amber-300">
                  <strong>Alerta:</strong> {qrPlan.medicationAlert}
                </p>
              )}
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 min-h-[42px] rounded-xl bg-[#1B4332] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Porta da Baia</span>
              </button>
              <button
                type="button"
                onClick={() => setQrPlan(null)}
                className="min-h-[42px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Diet Modal */}
      {dietModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setDietModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Nova Dieta Individual</h2>
              <button type="button" onClick={() => setDietModal(false)}>
                <X className="w-5 h-5 text-neutral-500" />
              </button>
            </div>
            <form onSubmit={handleSaveDiet} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Animal *</label>
                  <select
                    value={horseId}
                    onChange={(e) => {
                      setHorseId(e.target.value);
                      const found = horses.find((h) => h.id === e.target.value);
                      if (found?.stall) setStall(found.stall);
                    }}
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
                  <label className="block font-semibold mb-1">Baia *</label>
                  <input
                    type="text"
                    required
                    value={stall}
                    onChange={(e) => setStall(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">Tipo de Ração *</label>
                  <input
                    type="text"
                    required
                    value={feedType}
                    onChange={(e) => setFeedType(e.target.value)}
                    placeholder="Ex: Ração Performance 14%"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Kg/Dia *</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={feedKgPerDay}
                    onChange={(e) => setFeedKgPerDay(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">Volumoso / Feno</label>
                  <input
                    type="text"
                    value={hayType}
                    onChange={(e) => setHayType(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Kg/Dia</label>
                  <input
                    type="number"
                    step="0.5"
                    value={hayKgPerDay}
                    onChange={(e) => setHayKgPerDay(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Suplementos</label>
                <input
                  type="text"
                  value={supplements}
                  onChange={(e) => setSupplements(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Horários de Trato</label>
                <input
                  type="text"
                  value={feedingTimes}
                  onChange={(e) => setFeedingTimes(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Alerta Medicamentoso para Tratador</label>
                <input
                  type="text"
                  value={medicationAlert}
                  onChange={(e) => setMedicationAlert(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDietModal(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingDiet}
                  className="min-h-[40px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold disabled:opacity-60"
                >
                  {savingDiet ? 'Salvando...' : 'Salvar Dieta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inventory Modal */}
      {invModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setInvModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Novo Item no Almoxarifado</h2>
              <button type="button" onClick={() => setInvModal(false)}>
                <X className="w-5 h-5 text-neutral-500" />
              </button>
            </div>
            <form onSubmit={handleSaveInv} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Nome do Insumo *</label>
                <input
                  type="text"
                  required
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Categoria</label>
                  <select
                    value={invCategory}
                    onChange={(e) => setInvCategory(e.target.value as InventoryCategory)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Ração">Ração</option>
                    <option value="Volumoso/Feno">Volumoso/Feno</option>
                    <option value="Serragem">Serragem</option>
                    <option value="Medicamento">Medicamento</option>
                    <option value="Suplemento">Suplemento</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Unidade</label>
                  <input
                    type="text"
                    required
                    value={invUnit}
                    onChange={(e) => setInvUnit(e.target.value)}
                    placeholder="kg, fardos, un"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Qtd Atual</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={invQty}
                    onChange={(e) => setInvQty(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Mínimo</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={invMin}
                    onChange={(e) => setInvMin(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Consumo/Dia</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={invDaily}
                    onChange={(e) => setInvDaily(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Fornecedor</label>
                <input
                  type="text"
                  value={invSupplier}
                  onChange={(e) => setInvSupplier(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInvModal(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingInv}
                  className="min-h-[40px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold disabled:opacity-60"
                >
                  {savingInv ? 'Salvando...' : 'Salvar Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
