import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Search,
  Plus,
  FileDown,
  Share2,
  QrCode,
  Edit3,
  Trash2,
  X,
  Trophy,
  GitBranch,
  Printer,
  Scale,
  TrendingUp,
  Send,
} from 'lucide-react';
import { doc, getDocFromServer } from 'firebase/firestore';
import { useHaras } from '../context/HarasContext';
import { HORSE_IMAGES } from '../data/seedData';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  parseFriendlyFirestoreError,
} from '../lib/firebase';
import { exportHorseSalePdf, shareHorseSalePdf } from '../utils/pdfExport';
import { sendHorseWhatsApp } from '../utils/whatsapp';
import {
  compressHorsePhoto,
  deleteLocalHorsePhoto,
  getHorsePhotoFileError,
  getLocalHorsePhotoBlobs,
  getLocalHorsePhotoErrorMessage,
  saveLocalHorsePhoto,
} from '../utils/localHorsePhotos';
import type { Horse, HorseCategory, HorseSex, HorseStatus, WeightPoint } from '../types';

function buildFallbackWeightHistory(horse: Horse): WeightPoint[] {
  const current = horse.weightKg && horse.weightKg > 0 ? horse.weightKg : 460;
  const months = ['Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov'];
  const isYoung = horse.sex === 'Potro' || horse.sex === 'Potra';
  const monthlyGain = isYoung ? 8 : 3;
  return months.map((month, idx) => ({
    month,
    weightKg: Math.max(100, Math.round(current - (months.length - 1 - idx) * monthlyGain)),
  }));
}

function formatBRL(val?: number): string {
  if (!val) return '—';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

const EMPTY_FORM: Omit<Horse, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> = {
  name: '',
  breeder: '',
  horseOwner: '',
  book: '',
  registryNumber: '',
  breed: 'Mangalarga Marchador',
  chip: '',
  coat: '',
  exam: '',
  alive: true,
  blocked: false,
  sex: 'Égua',
  birthDate: '',
  category: 'Matriz',
  stall: '',
  status: 'Ativo',
  photoUrl: HORSE_IMAGES.stallion,
  sireName: '',
  damName: '',
  paternalGrandsire: '',
  paternalGranddam: '',
  maternalGrandsire: '',
  maternalGranddam: '',
  awards: [],
  forSale: false,
  salePrice: undefined,
  weightKg: undefined,
  bodyScore: 6,
  notes: '',
};

interface PlantelViewProps {
  initialSelectedHorseId?: string | null;
  onConsumeInitialHorse?: () => void;
}

export const PlantelView: React.FC<PlantelViewProps> = ({
  initialSelectedHorseId,
  onConsumeInitialHorse,
}) => {
  const { horses, health, activeHaras, isDemoMode, saveHorse, deleteHorse, notify } = useHaras();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('Todos');
  const [statusFilter, setStatusFilter] = useState<string>('Ativo');
  const [selectedHorseId, setSelectedHorseId] = useState<string | null>(null);
  const [newWeightInput, setNewWeightInput] = useState('');
  const [qrHorse, setQrHorse] = useState<Horse | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState(EMPTY_FORM);
  const [awardsText, setAwardsText] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [clearLocalPhoto, setClearLocalPhoto] = useState(false);
  const [localPhotoState, setLocalPhotoState] = useState<{
    harasId: string;
    urls: Record<string, string>;
  }>({ harasId: '', urls: {} });
  const [localPhotoLoadError, setLocalPhotoLoadError] = useState<string | null>(null);
  const [photoRefreshKey, setPhotoRefreshKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const localPhotoUrls = localPhotoState.harasId === activeHaras.id ? localPhotoState.urls : {};

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      return;
    }

    const previewUrl = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [photoFile]);

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];
    setLocalPhotoState({ harasId: activeHaras.id, urls: {} });

    void getLocalHorsePhotoBlobs(activeHaras.id, horses.map((horse) => horse.id))
      .then((photos) => {
        if (!active) return;
        const urls: Record<string, string> = {};
        for (const [horseId, image] of photos) {
          const url = URL.createObjectURL(image);
          objectUrls.push(url);
          urls[horseId] = url;
        }
        setLocalPhotoLoadError(null);
        setLocalPhotoState({ harasId: activeHaras.id, urls });
      })
      .catch((error: unknown) => {
        if (active) setLocalPhotoLoadError(getLocalHorsePhotoErrorMessage(error));
      });

    return () => {
      active = false;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [activeHaras.id, horses, photoRefreshKey]);

  useEffect(() => {
    if (initialSelectedHorseId) {
      setSelectedHorseId(initialSelectedHorseId);
      setStatusFilter('Todos');
      setCatFilter('Todos');
      onConsumeInitialHorse?.();
    }
  }, [initialSelectedHorseId, onConsumeInitialHorse]);

  const selectedHorse = useMemo(
    () => (selectedHorseId ? horses.find((h) => h.id === selectedHorseId) || null : null),
    [horses, selectedHorseId]
  );
  const getHorsePhotoUrl = (horse: Horse) =>
    localPhotoUrls[horse.id] || horse.photoUrl || HORSE_IMAGES.stallion;
  const formPhotoUrl =
    photoPreviewUrl ||
    (!clearLocalPhoto && editingId ? localPhotoUrls[editingId] : null) ||
    form.photoUrl;

  const weightChartData = useMemo(() => {
    if (!selectedHorse) return [];
    if (selectedHorse.weightHistory && selectedHorse.weightHistory.length >= 2) {
      return selectedHorse.weightHistory.slice(-6);
    }
    return buildFallbackWeightHistory(selectedHorse);
  }, [selectedHorse]);

  const weightDelta6m = useMemo(() => {
    if (weightChartData.length < 2) return 0;
    return Number(
      (weightChartData[weightChartData.length - 1].weightKg - weightChartData[0].weightKg).toFixed(1)
    );
  }, [weightChartData]);

  const filteredHorses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return horses.filter((h) => {
      if (statusFilter !== 'Todos' && h.status !== statusFilter) return false;
      if (catFilter !== 'Todos' && h.category !== catFilter) return false;
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) ||
        (h.registryNumber || '').toLowerCase().includes(q) ||
        h.breed.toLowerCase().includes(q) ||
        (h.stall || '').toLowerCase().includes(q)
      );
    });
  }, [horses, search, catFilter, statusFilter]);

  const getOffspring = (horse: Horse) => {
    const target = horse.name.trim().toLowerCase();
    return horses.filter(
      (other) =>
        other.id !== horse.id &&
        ((other.sireName || '').trim().toLowerCase() === target ||
          (other.damName || '').trim().toLowerCase() === target)
    );
  };

  const openNewForm = () => {
    setEditingId(undefined);
    setForm(EMPTY_FORM);
    setAwardsText('');
    setPhotoFile(null);
    setPhotoError(null);
    setClearLocalPhoto(false);
    setFormOpen(true);
  };

  const openEditForm = (horse: Horse) => {
    setEditingId(horse.id);
    setPhotoFile(null);
    setPhotoError(null);
    setClearLocalPhoto(false);
    setForm({
      name: horse.name,
      breeder: horse.breeder || '',
      horseOwner: horse.horseOwner || '',
      book: horse.book || '',
      registryNumber: horse.registryNumber || '',
      breed: horse.breed,
      chip: horse.chip || '',
      coat: horse.coat || '',
      exam: horse.exam || '',
      alive: horse.alive ?? (horse.status !== 'Falecido'),
      blocked: horse.blocked ?? false,
      sex: horse.sex,
      birthDate: horse.birthDate || '',
      category: horse.category,
      stall: horse.stall || '',
      status: horse.status,
      photoUrl: horse.photoUrl || HORSE_IMAGES.stallion,
      sireName: horse.sireName || '',
      damName: horse.damName || '',
      paternalGrandsire: horse.paternalGrandsire || '',
      paternalGranddam: horse.paternalGranddam || '',
      maternalGrandsire: horse.maternalGrandsire || '',
      maternalGranddam: horse.maternalGranddam || '',
      awards: horse.awards || [],
      forSale: Boolean(horse.forSale),
      salePrice: horse.salePrice,
      weightKg: horse.weightKg,
      bodyScore: horse.bodyScore,
      weightHistory: horse.weightHistory,
      notes: horse.notes || '',
    });
    setAwardsText((horse.awards || []).join('\n'));
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setPhotoFile(null);
    setPhotoError(null);
    setClearLocalPhoto(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setPhotoError(null);
    try {
      let compressedPhoto: Blob | null = null;
      if (photoFile) {
        setPhotoProcessing(true);
        try {
          compressedPhoto = await compressHorsePhoto(photoFile);
        } catch (error) {
          const message = getLocalHorsePhotoErrorMessage(error);
          setPhotoError(message);
          notify(message, 'error');
          return;
        } finally {
          setPhotoProcessing(false);
        }
      }

      const awards = awardsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 30);

      const savedId = await saveHorse({
        ...form,
        photoUrl: form.photoUrl,
        id: editingId,
        awards,
        salePrice: form.salePrice !== undefined && form.salePrice !== null && String(form.salePrice) !== ''
          ? Number(form.salePrice)
          : undefined,
        weightKg: form.weightKg !== undefined && form.weightKg !== null && String(form.weightKg) !== ''
          ? Number(form.weightKg)
          : undefined,
        bodyScore: form.bodyScore !== undefined && form.bodyScore !== null && String(form.bodyScore) !== ''
          ? Number(form.bodyScore)
          : undefined,
      });

      if (compressedPhoto) {
        setPhotoProcessing(true);
        try {
          await saveLocalHorsePhoto(activeHaras.id, savedId, compressedPhoto);
        } catch (error) {
          const message = getLocalHorsePhotoErrorMessage(error);
          setEditingId(savedId);
          setPhotoError(message);
          notify(`A ficha foi salva, mas a foto não ficou salva neste dispositivo: ${message}`, 'error');
          return;
        } finally {
          setPhotoProcessing(false);
        }
      } else if (clearLocalPhoto && editingId) {
        setPhotoProcessing(true);
        try {
          await deleteLocalHorsePhoto(activeHaras.id, savedId);
        } catch (error) {
          const message = getLocalHorsePhotoErrorMessage(error);
          setEditingId(savedId);
          setPhotoError(message);
          notify(`A ficha foi salva, mas não foi possível remover a foto local: ${message}`, 'error');
          return;
        } finally {
          setPhotoProcessing(false);
        }
      }

      setPhotoRefreshKey((current) => current + 1);
      setLocalPhotoLoadError(null);
      setFormOpen(false);
      setPhotoFile(null);
      setClearLocalPhoto(false);
      notify(editingId ? 'Ficha do animal atualizada.' : 'Novo animal cadastrado no plantel.');
      if (selectedHorseId && selectedHorseId === savedId) {
        setSelectedHorseId(savedId);
      }
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setPhotoProcessing(false);
      setSaving(false);
    }
  };

  const handleQuickWeightLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHorse) return;
    const val = Number(newWeightInput);
    if (!Number.isFinite(val) || val <= 0 || val > 2000) return;
    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const currMonth = monthNames[new Date().getMonth()];
    const baseHistory =
      selectedHorse.weightHistory && selectedHorse.weightHistory.length > 0
        ? [...selectedHorse.weightHistory]
        : buildFallbackWeightHistory(selectedHorse);
    const updatedHistory =
      baseHistory[baseHistory.length - 1]?.month === currMonth
        ? [...baseHistory.slice(0, -1), { month: currMonth, weightKg: val }]
        : [...baseHistory.slice(-5), { month: currMonth, weightKg: val }];

    try {
      await saveHorse({
        ...selectedHorse,
        weightKg: val,
        weightHistory: updatedHistory,
      });
      setNewWeightInput('');
      notify(`Pesagem de ${val} kg registrada para ${selectedHorse.name}.`);
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    }
  };

  const fetchFreshHorseForShare = async (horse: Horse): Promise<Horse> => {
    if (
      isDemoMode ||
      !auth.currentUser?.emailVerified ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    ) {
      return horse;
    }

    const path = `haras/${activeHaras.id}/horses/${horse.id}`;
    try {
      const snap = await getDocFromServer(doc(db, 'haras', activeHaras.id, 'horses', horse.id));
      if (snap.exists()) {
        return {
          ...horse,
          ...(snap.data() as Omit<Horse, 'id'>),
          id: snap.id,
        };
      }
      return horse;
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        handleFirestoreError(error, OperationType.GET, path);
      }
      return horse;
    }
  };

  const handleWhatsAppShare = async (horse: Horse) => {
    try {
      const freshHorse = await fetchFreshHorseForShare(horse);
      sendHorseWhatsApp(activeHaras.name, freshHorse, freshHorse.photoUrl);
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    }
  };

  const getHorseSalePdfPhotoOptions = async (horse: Horse) => {
    let photoBlob: Blob | null = null;
    try {
      const localPhotos = await getLocalHorsePhotoBlobs(activeHaras.id, [horse.id]);
      photoBlob = localPhotos.get(horse.id) || null;
    } catch {
      photoBlob = null;
    }
    return {
      photoBlob,
      photoUrl: horse.photoUrl || getHorsePhotoUrl(horse),
      cacheBust: true,
    };
  };

  const handleDownloadSalePdf = async (horse: Horse) => {
    setPdfBusy(true);
    try {
      const freshHorse = await fetchFreshHorseForShare(horse);
      const photoOptions = await getHorseSalePdfPhotoOptions(freshHorse);
      await exportHorseSalePdf(
        freshHorse,
        activeHaras,
        getOffspring(freshHorse),
        health,
        photoOptions
      );
      notify('PDF comercial gerado para download.');
    } catch (err) {
      const message =
        err instanceof Error && err.message.includes('permission')
          ? parseFriendlyFirestoreError(err)
          : 'Não foi possível gerar o PDF comercial.';
      notify(message, 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleShareSalePdf = async (horse: Horse) => {
    setPdfBusy(true);
    try {
      const freshHorse = await fetchFreshHorseForShare(horse);
      const photoOptions = await getHorseSalePdfPhotoOptions(freshHorse);
      const outcome = await shareHorseSalePdf(
        freshHorse,
        activeHaras,
        getOffspring(freshHorse),
        health,
        photoOptions
      );
      if (outcome === 'shared') {
        notify('PDF comercial enviado para compartilhamento.');
      } else if (outcome === 'downloaded') {
        notify('PDF gerado com a foto atualizada e baixado para envio.');
      }
    } catch (err) {
      const message =
        err instanceof Error && err.message.includes('permission')
          ? parseFriendlyFirestoreError(err)
          : 'Não foi possível gerar o PDF para envio.';
      notify(message, 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Plantel & Ficha 360°
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Genealogia visual, histórico de progênie, premiações, PDF comercial e QR Code de baia
          </p>
        </div>
        <button
          type="button"
          onClick={openNewForm}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Cadastrar Animal</span>
        </button>
      </div>

      {localPhotoLoadError && (
        <p
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
        >
          As fotos locais não puderam ser carregadas: {localPhotoLoadError}
        </p>
      )}

      {/* Filters Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
        <div className="relative w-full lg:flex-1 lg:max-w-md min-w-0">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, registro, raça ou baia..."
            className="w-full min-h-[42px] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B4332] dark:focus:ring-[#D4A373]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto max-w-full min-w-0">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 max-w-full overflow-x-auto no-scrollbar">
            {['Todos', 'Reprodutor', 'Matriz', 'Competição', 'Venda'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  catFilter === cat
                    ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] px-3 text-xs font-semibold"
          >
            <option value="Todos">Todos os Status</option>
            <option value="Ativo">Ativos</option>
            <option value="Vendido">Vendidos</option>
            <option value="Falecido">Falecidos</option>
          </select>
        </div>
      </div>

      {/* Horses Grid */}
      {filteredHorses.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-12 text-center">
          <p className="text-sm font-semibold">Nenhum animal encontrado com estes filtros.</p>
          <p className="text-xs text-neutral-500 mt-1">
            Ajuste sua busca ou cadastre um novo cavalo no plantel.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredHorses.map((horse) => {
            const offspringCount = getOffspring(horse).length;
            const photoUrl = getHorsePhotoUrl(horse);
            return (
              <article
                key={horse.id}
                className="group rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] overflow-hidden flex flex-col hover:border-[#1B4332]/40 dark:hover:border-[#D4A373]/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setSelectedHorseId(horse.id)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-[#1B4332] to-[#0D1F17] text-left"
                >
                  <img
                    src={photoUrl}
                    alt={horse.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <p className="text-[11px] font-medium text-[#D4A373] truncate">
                      {horse.breed} · {horse.category} · {horse.status}
                    </p>
                    <h3 className="text-lg font-bold leading-tight truncate mt-0.5">
                      {horse.name}
                    </h3>
                  </div>
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                    <p className="truncate">
                      <span className="text-neutral-400">Registro:</span>{' '}
                      <span className="font-mono-num font-medium">
                        {horse.registryNumber || 'Sem registro'}
                      </span>
                    </p>
                    <p className="truncate">
                      <span className="text-neutral-400">Baia:</span> {horse.stall || 'Piquete'} ·{' '}
                      {horse.sex} · {horse.coat || '—'}
                    </p>
                    <p className="truncate">
                      <span className="text-neutral-400">Pais:</span>{' '}
                      {horse.sireName || '—'} × {horse.damName || '—'}
                    </p>
                    <p className="tabular-nums">
                      <span className="text-neutral-400">Progênie:</span> {offspringCount} filho(s)
                      {horse.forSale && horse.salePrice ? (
                        <>
                          {' '}
                          ·{' '}
                          <span className="font-semibold text-[#1B4332] dark:text-[#D4A373]">
                            À venda: {formatBRL(horse.salePrice)}
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedHorseId(horse.id)}
                      className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373] hover:underline whitespace-nowrap"
                    >
                      Abrir Ficha 360°
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setQrHorse(horse)}
                        title="QR Code da Baia"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        <QrCode className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleWhatsAppShare(horse)}
                        title="Compartilhar no WhatsApp"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(horse)}
                        title="Editar"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Horse 360 Detail Modal */}
      {selectedHorse && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-2.5 sm:p-6"
          onClick={() => setSelectedHorseId(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Action Bar */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 sm:py-4 bg-white/95 dark:bg-[#141F1A]/95 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800">
              <div className="min-w-0">
                <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                  Ficha 360° · {selectedHorse.breed}
                </p>
                <h2 className="text-lg sm:text-xl font-bold truncate">{selectedHorse.name}</h2>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => void handleDownloadSalePdf(selectedHorse)}
                  className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                >
                  <FileDown className="w-4 h-4" />
                  <span className="hidden sm:inline">{pdfBusy ? 'Gerando...' : 'PDF Venda'}</span>
                </button>
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => void handleShareSalePdf(selectedHorse)}
                  title="Enviar PDF com foto atualizada"
                  className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap disabled:opacity-60"
                >
                  <Send className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373]" />
                  <span className="hidden sm:inline">Enviar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleWhatsAppShare(selectedHorse)}
                  className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4 text-emerald-600" />
                  <span className="hidden sm:inline">WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrHorse(selectedHorse)}
                  className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
                >
                  <QrCode className="w-4 h-4" />
                  <span className="hidden sm:inline">QR Baia</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedHorseId(null)}
                  aria-label="Fechar"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-8">
              {/* Hero Photo + Identification */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                <div className="aspect-[4/3] md:aspect-auto md:min-h-[260px] rounded-2xl overflow-hidden bg-[#1B4332]">
                  <img
                    src={getHorsePhotoUrl(selectedHorse)}
                    alt={selectedHorse.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm content-start">
                  <div>
                    <p className="text-xs text-neutral-400">Registro</p>
                    <p className="font-mono-num font-semibold mt-0.5">
                      {selectedHorse.registryNumber || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Livro</p>
                    <p className="font-semibold mt-0.5">{selectedHorse.book || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Criador</p>
                    <p className="font-semibold mt-0.5">{selectedHorse.breeder || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Proprietário do animal</p>
                    <p className="font-semibold mt-0.5">{selectedHorse.horseOwner || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Chip Eletrônico</p>
                    <p className="font-mono-num font-semibold mt-0.5">
                      {selectedHorse.chip || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Sexo · Pelagem</p>
                    <p className="font-semibold mt-0.5">
                      {selectedHorse.sex} · {selectedHorse.coat || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Nascimento</p>
                    <p className="font-mono-num font-semibold mt-0.5">
                      {selectedHorse.birthDate || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Categoria · Status</p>
                    <p className="font-semibold mt-0.5">
                      {selectedHorse.category} · {selectedHorse.status}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Exame</p>
                    <p className="font-semibold mt-0.5">{selectedHorse.exam || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Vivo · Bloqueado</p>
                    <p className="font-semibold mt-0.5">
                      {(selectedHorse.alive ?? (selectedHorse.status !== 'Falecido')) ? 'Sim' : 'Não'}
                      {' · '}
                      {selectedHorse.blocked ? 'Sim' : 'Não'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Baia / Piquete</p>
                    <p className="font-semibold mt-0.5">{selectedHorse.stall || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Peso · Escore Corporal</p>
                    <p className="font-mono-num font-semibold mt-0.5">
                      {selectedHorse.weightKg ? `${selectedHorse.weightKg} kg` : '—'} ·{' '}
                      {selectedHorse.bodyScore ? `EC ${selectedHorse.bodyScore}/9` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-400">Comercialização</p>
                    <p className="font-mono-num font-semibold text-[#1B4332] dark:text-[#D4A373] mt-0.5">
                      {selectedHorse.forSale && selectedHorse.salePrice
                        ? formatBRL(selectedHorse.salePrice)
                        : 'Não listado para venda'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Weight Gain History (6 Months) LineChart */}
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#0D1411] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Scale className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373]" />
                      <h3 className="text-base font-bold">
                        Evolução de Ganho de Peso (Últimos 6 Meses)
                      </h3>
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums flex items-center gap-2">
                      <span>
                        Peso atual:{' '}
                        <strong className="text-[#14201B] dark:text-[#F1F5F3]">
                          {weightChartData[weightChartData.length - 1]?.weightKg ?? '—'} kg
                        </strong>
                      </span>
                      <span>·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          weightDelta6m >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        <TrendingUp className="w-3.5 h-3.5" />
                        {weightDelta6m >= 0 ? `+${weightDelta6m}` : weightDelta6m} kg em 6 meses
                      </span>
                    </p>
                  </div>

                  <form
                    onSubmit={handleQuickWeightLog}
                    className="flex items-center gap-2 shrink-0"
                  >
                    <input
                      type="number"
                      min={50}
                      max={1500}
                      step="0.5"
                      value={newWeightInput}
                      onChange={(e) => setNewWeightInput(e.target.value)}
                      placeholder="Novo peso (kg)"
                      className="w-32 min-h-[36px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141F1A] px-3 text-xs font-mono-num"
                    />
                    <button
                      type="submit"
                      className="min-h-[36px] px-3 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold whitespace-nowrap"
                    >
                      Atualizar Peso
                    </button>
                  </form>
                </div>

                <div className="h-[210px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={weightChartData}
                      margin={{ top: 8, right: 14, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis
                        domain={['dataMin - 10', 'dataMax + 10']}
                        tick={{ fontSize: 11 }}
                        unit=" kg"
                      />
                      <Tooltip
                        formatter={(val) => [`${Number(val ?? 0)} kg`, 'Peso']}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid rgba(0,0,0,0.08)',
                          fontSize: '12px',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="weightKg"
                        name="Peso (kg)"
                        stroke="#1B4332"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#D4A373', stroke: '#1B4332', strokeWidth: 2 }}
                        activeDot={{ r: 6, fill: '#1B4332', stroke: '#D4A373', strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Visual 3-Generation Genealogy Tree */}
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <GitBranch className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373]" />
                  <h3 className="text-base font-bold">Árvore Genealógica Visual</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0D1411] p-4">
                  {/* Gen 1: Subject */}
                  <div className="rounded-xl border border-[#1B4332]/30 dark:border-[#D4A373]/40 bg-white dark:bg-[#141F1A] p-4">
                    <p className="text-[11px] font-semibold text-[#1B4332] dark:text-[#D4A373]">
                      Animal
                    </p>
                    <p className="text-sm font-bold mt-1">{selectedHorse.name}</p>
                    <p className="text-xs text-neutral-500 mt-0.5">{selectedHorse.breed}</p>
                  </div>

                  {/* Gen 2: Parents */}
                  <div className="space-y-3">
                    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-3">
                      <p className="text-[11px] text-neutral-400">Pai (Garanhão)</p>
                      <p className="text-sm font-semibold mt-0.5">
                        {selectedHorse.sireName || 'Não informado'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-3">
                      <p className="text-[11px] text-neutral-400">Mãe (Matriz)</p>
                      <p className="text-sm font-semibold mt-0.5">
                        {selectedHorse.damName || 'Não informada'}
                      </p>
                    </div>
                  </div>

                  {/* Gen 3: Grandparents */}
                  <div className="space-y-2 text-xs">
                    <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] px-3 py-2">
                      <span className="text-neutral-400">Avô Pat.: </span>
                      <span className="font-medium">
                        {selectedHorse.paternalGrandsire || '—'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] px-3 py-2">
                      <span className="text-neutral-400">Avó Pat.: </span>
                      <span className="font-medium">
                        {selectedHorse.paternalGranddam || '—'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] px-3 py-2">
                      <span className="text-neutral-400">Avô Mat.: </span>
                      <span className="font-medium">
                        {selectedHorse.maternalGrandsire || '—'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] px-3 py-2">
                      <span className="text-neutral-400">Avó Mat.: </span>
                      <span className="font-medium">
                        {selectedHorse.maternalGranddam || '—'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Automatic Progeny History + Awards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-base font-bold mb-3">
                    Histórico de Progênie (Filhos no Plantel)
                  </h3>
                  {(() => {
                    const kids = getOffspring(selectedHorse);
                    if (kids.length === 0) {
                      return (
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
                          Este animal ainda não possui filhos registrados vinculados no plantel.
                        </p>
                      );
                    }
                    return (
                      <div className="divide-y divide-neutral-100 dark:divide-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-800">
                        {kids.map((kid) => {
                          const partner =
                            (kid.sireName || '').toLowerCase() ===
                            selectedHorse.name.toLowerCase()
                              ? kid.damName
                              : kid.sireName;
                          return (
                            <div
                              key={kid.id}
                              className="p-3.5 flex items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold">{kid.name}</p>
                                <p className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                                  Nasc. {kid.birthDate || '—'} · Cruzamento com {partner || '—'}
                                </p>
                              </div>
                              <span className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373]">
                                {kid.status}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Trophy className="w-4 h-4 text-[#D4A373]" />
                    <h3 className="text-base font-bold">Premiações & Títulos</h3>
                  </div>
                  {selectedHorse.awards && selectedHorse.awards.length > 0 ? (
                    <ul className="space-y-2 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 text-xs">
                      {selectedHorse.awards.map((a, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono-num text-[#D4A373] font-bold">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          <span>{a}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
                      Nenhuma premiação cadastrada até o momento.
                    </p>
                  )}
                </div>
              </div>

              {selectedHorse.notes && (
                <div>
                  <h3 className="text-sm font-bold mb-1.5">Observações Técnicas</h3>
                  <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                    {selectedHorse.notes}
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    try {
                      await deleteHorse(selectedHorse.id);
                      let photoCleanupError: string | null = null;
                      try {
                        await deleteLocalHorsePhoto(activeHaras.id, selectedHorse.id);
                      } catch (error) {
                        photoCleanupError = getLocalHorsePhotoErrorMessage(error);
                      }
                      setPhotoRefreshKey((current) => current + 1);
                      setSelectedHorseId(null);
                      notify(
                        photoCleanupError
                          ? `Animal removido, mas a foto local permaneceu neste dispositivo: ${photoCleanupError}`
                          : 'Animal removido do plantel.',
                        photoCleanupError ? 'error' : 'success'
                      );
                    } catch (err) {
                      notify(parseFriendlyFirestoreError(err), 'error');
                    } finally {
                      setDeleting(false);
                    }
                  }}
                  className="text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5 hover:underline disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{deleting ? 'Excluindo...' : 'Excluir Animal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditForm(selectedHorse)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Editar Ficha</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stall QR Code Modal */}
      {qrHorse && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setQrHorse(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373]">
              Identificação de Baia · {activeHaras.name}
            </p>
            <h3 className="mt-1 text-xl font-bold">{qrHorse.name}</h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              {qrHorse.stall || 'Piquete'} · {qrHorse.registryNumber || qrHorse.breed}
            </p>

            <div className="my-6 inline-flex p-4 rounded-2xl bg-white border border-neutral-200">
              <QRCodeSVG
                value={`${window.location.origin}/?baia=${qrHorse.id}`}
                size={196}
                fgColor="#1B4332"
                level="M"
              />
            </div>

            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Escaneie com a câmera do celular na porta da baia para abrir a dieta, medicamentos e ficha do animal.
            </p>

            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 min-h-[42px] rounded-xl bg-[#1B4332] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Placa</span>
              </button>
              <button
                type="button"
                onClick={() => setQrHorse(null)}
                className="min-h-[42px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Horse Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6"
          onClick={closeForm}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold">
                {editingId ? 'Editar Ficha do Animal' : 'Cadastrar Novo Animal'}
              </h2>
              <button
                type="button"
                onClick={closeForm}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nome do Animal *</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Raça *</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.breed}
                    onChange={(e) => setForm({ ...form, breed: e.target.value })}
                    placeholder="Ex: Mangalarga Marchador, Quarto de Milha"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Criador</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={form.breeder || ''}
                    onChange={(e) => setForm({ ...form, breeder: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Proprietário do animal</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={form.horseOwner || ''}
                    onChange={(e) => setForm({ ...form, horseOwner: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Livro</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.book || ''}
                    onChange={(e) => setForm({ ...form, book: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Nº Registro</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.registryNumber}
                    onChange={(e) => setForm({ ...form, registryNumber: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Chip Eletrônico</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.chip}
                    onChange={(e) => setForm({ ...form, chip: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Sexo</label>
                  <select
                    value={form.sex}
                    onChange={(e) => setForm({ ...form, sex: e.target.value as HorseSex })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Garanhão">Garanhão</option>
                    <option value="Égua">Égua</option>
                    <option value="Castrado">Castrado</option>
                    <option value="Potro">Potro</option>
                    <option value="Potra">Potra</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Categoria</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as HorseCategory })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Matriz">Matriz</option>
                    <option value="Reprodutor">Reprodutor</option>
                    <option value="Competição">Competição</option>
                    <option value="Passeio">Passeio</option>
                    <option value="Venda">Venda</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Pelagem</label>
                  <input
                    type="text"
                    maxLength={50}
                    value={form.coat}
                    onChange={(e) => setForm({ ...form, coat: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Exame</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={form.exam || ''}
                    onChange={(e) => setForm({ ...form, exam: e.target.value })}
                    placeholder="Exame ou situação"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Data de Nascimento</label>
                  <input
                    type="date"
                    value={form.birthDate}
                    onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Baia / Piquete Atual</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.stall}
                    onChange={(e) => setForm({ ...form, stall: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as HorseStatus })}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Ativo">Ativo</option>
                    <option value="Vendido">Vendido</option>
                    <option value="Falecido">Falecido</option>
                  </select>
                </div>
                <label className="flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-200 px-3 text-xs dark:border-neutral-700">
                  <input
                    type="checkbox"
                    checked={form.alive ?? true}
                    onChange={(e) => setForm({ ...form, alive: e.target.checked })}
                    className="accent-[#1B4332]"
                  />
                  <span>Vivo</span>
                </label>
                <label className="flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-200 px-3 text-xs dark:border-neutral-700">
                  <input
                    type="checkbox"
                    checked={form.blocked ?? false}
                    onChange={(e) => setForm({ ...form, blocked: e.target.checked })}
                    className="accent-[#1B4332]"
                  />
                  <span>Bloqueado</span>
                </label>
              </div>

              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <p className="text-xs font-bold mb-2 text-[#1B4332] dark:text-[#D4A373]">
                  Genealogia (Pais e Avós)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Nome do Pai"
                    value={form.sireName}
                    onChange={(e) => setForm({ ...form, sireName: e.target.value })}
                    className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Nome da Mãe"
                    value={form.damName}
                    onChange={(e) => setForm({ ...form, damName: e.target.value })}
                    className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Avô Paterno"
                    value={form.paternalGrandsire}
                    onChange={(e) => setForm({ ...form, paternalGrandsire: e.target.value })}
                    className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Avó Paterna"
                    value={form.paternalGranddam}
                    onChange={(e) => setForm({ ...form, paternalGranddam: e.target.value })}
                    className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Avô Materno"
                    value={form.maternalGrandsire}
                    onChange={(e) => setForm({ ...form, maternalGrandsire: e.target.value })}
                    className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Avó Materna"
                    value={form.maternalGranddam}
                    onChange={(e) => setForm({ ...form, maternalGranddam: e.target.value })}
                    className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <div>
                  <label className="block text-xs font-semibold mb-1">Foto do animal</label>
                  <select
                    value={form.photoUrl}
                    onChange={(e) => {
                      setForm({ ...form, photoUrl: e.target.value });
                      setPhotoFile(null);
                      setPhotoError(null);
                      setClearLocalPhoto(Boolean(editingId && localPhotoUrls[editingId]));
                    }}
                    className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  >
                    {form.photoUrl && !Object.values(HORSE_IMAGES).includes(form.photoUrl) && (
                      <option value={form.photoUrl}>Foto cadastrada</option>
                    )}
                    <option value={HORSE_IMAGES.stallion}>Alazão / Garanhão</option>
                    <option value={HORSE_IMAGES.mare}>Palomina / Matriz</option>
                    <option value={HORSE_IMAGES.crioulo}>Tordilho / Esporte</option>
                    <option value={HORSE_IMAGES.competition}>Castanho / Salto</option>
                  </select>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-neutral-100 dark:bg-neutral-800">
                      <img
                        src={formPhotoUrl}
                        alt="Prévia da foto do animal"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="inline-flex min-h-[36px] cursor-pointer items-center rounded-lg border border-neutral-200 px-3 text-xs font-semibold dark:border-neutral-700">
                        Escolher foto
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          disabled={saving}
                          onChange={(e) => {
                            const selectedFile = e.currentTarget.files?.[0];
                            e.currentTarget.value = '';
                            if (!selectedFile) return;

                            const validationError = getHorsePhotoFileError(selectedFile);
                            if (validationError) {
                              setPhotoFile(null);
                              setPhotoError(validationError);
                              return;
                            }

                            setClearLocalPhoto(false);
                            setPhotoError(null);
                            setPhotoFile(selectedFile);
                          }}
                        />
                      </label>
                      <p className="mt-1 text-[10px] text-neutral-500">
                        {photoFile ? photoFile.name : 'JPG, PNG ou WebP (original até 10 MB)'}
                      </p>
                    </div>
                  </div>
                  {editingId && localPhotoUrls[editingId] && (
                    <button
                      type="button"
                      onClick={() => {
                        setClearLocalPhoto((current) => !current);
                        setPhotoFile(null);
                      }}
                      className="mt-2 text-[10px] font-semibold text-[#1B4332] underline dark:text-[#D4A373]"
                    >
                      {clearLocalPhoto ? 'Manter foto deste dispositivo' : 'Remover foto deste dispositivo'}
                    </button>
                  )}
                  <p className="mt-2 text-[10px] text-neutral-500">
                    A foto será reduzida e salva somente neste navegador/dispositivo (até 1 MB). Ela não sincroniza com a equipe nem com o Firebase.
                  </p>
                  {photoError && (
                    <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
                      {photoError}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Disponível para Venda?</label>
                  <select
                    value={form.forSale ? 'sim' : 'nao'}
                    onChange={(e) => setForm({ ...form, forSale: e.target.value === 'sim' })}
                    className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  >
                    <option value="nao">Não (Plantel)</option>
                    <option value="sim">Sim (À Venda)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Valor Comercial (R$)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.salePrice ?? ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        salePrice: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Premiações e Títulos (uma por linha)
                </label>
                <textarea
                  rows={2}
                  value={awardsText}
                  onChange={(e) => setAwardsText(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] p-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Observações</label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] p-3 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeForm}
                  className="min-h-[42px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold"
                >
                  {photoProcessing ? 'Processando foto local...' : saving ? 'Salvando...' : 'Salvar Ficha'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
