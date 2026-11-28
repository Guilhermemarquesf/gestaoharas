import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import type { HealthCategory, InventoryCategory } from '../types';

interface SmartEntryModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'voice' | 'photo';
}

interface ExtractedPayload {
  entryType: 'financeiro' | 'estoque' | 'sanidade';
  txType: 'Despesa' | 'Receita';
  category: string;
  description: string;
  amount: number;
  dueDate: string;
  paid: boolean;
  horseName?: string;
  counterparty?: string;
  inventoryName?: string;
  inventoryCategory?: InventoryCategory;
  inventoryQuantity?: number;
  inventoryUnit?: string;
  healthCategory?: HealthCategory;
  summaryMessage: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const EXAMPLE_PHRASES = [
  'Gastei 150 reais com ração hoje',
  'Recebi 4.500 da cobertura do Trovão Real para Fazenda Boa Vista',
  'Comprei 20 fardos de feno Tifton por 640 reais',
  'Vacina de influenza no Trovão Real hoje por 180 reais',
];

async function compressImageToJpegBase64(
  file: File
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo selecionado não é uma imagem válida.'));
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erro ao processar imagem no navegador.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ base64, mimeType: 'image/jpeg', previewUrl: dataUrl });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao converter áudio gravado.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1] || '';
      resolve(base64);
    };
    reader.readAsDataURL(blob);
  });
}

export const SmartEntryModal: React.FC<SmartEntryModalProps> = ({
  open,
  onClose,
  initialTab = 'voice',
}) => {
  const { horses, saveFinance, saveInventory, saveHealth, notify } = useHaras();

  const [tab, setTab] = useState<'voice' | 'photo'>(initialTab);
  const [textInput, setTextInput] = useState('');
  const [recordingMode, setRecordingMode] = useState<'idle' | 'speech' | 'audio'>('idle');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');

  const [extracted, setExtracted] = useState<ExtractedPayload | null>(null);
  const [alsoRecordFinance, setAlsoRecordFinance] = useState(true);
  const [saving, setSaving] = useState(false);

  const speechRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const resetForm = () => {
    setTextInput('');
    setImagePreview(null);
    setImageBase64(null);
    setExtracted(null);
    setErrorMsg(null);
    setRecordingMode('idle');
  };

  const handleClose = () => {
    try {
      speechRef.current?.stop();
    } catch {
      // ignore
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    resetForm();
    onClose();
  };

  const callSmartEntryApi = async (payload: {
    text?: string;
    imageBase64?: string;
    imageMimeType?: string;
    audioBase64?: string;
    audioMimeType?: string;
  }) => {
    setProcessing(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/smart-entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          horseNames: horses.map((h) => h.name),
          todayIso: new Date().toISOString().slice(0, 10),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Não foi possível interpretar este lançamento.');
      }
      if (data.transcript && !textInput.trim()) {
        setTextInput(data.transcript);
      }
      const ext = data.extracted as ExtractedPayload;
      setExtracted({
        ...ext,
        amount: Number(ext.amount) || 0,
        dueDate: ext.dueDate || new Date().toISOString().slice(0, 10),
        paid: ext.paid ?? true,
      });
      setAlsoRecordFinance((Number(ext.amount) || 0) > 0);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao conectar com o leitor inteligente.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const startMediaRecorder = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecordingMode('idle');
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 200) return;
        try {
          const base64 = await blobToBase64(blob);
          await callSmartEntryApi({ audioBase64: base64, audioMimeType: mimeType });
        } catch (err: unknown) {
          setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar áudio.');
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingMode('audio');
    } catch {
      setErrorMsg(
        'Não foi possível acessar o microfone. Digite a frase abaixo ou permita o microfone no navegador.'
      );
      setRecordingMode('idle');
    }
  };

  const handleToggleVoice = async () => {
    setErrorMsg(null);
    if (recordingMode === 'speech') {
      speechRef.current?.stop();
      setRecordingMode('idle');
      return;
    }
    if (recordingMode === 'audio') {
      mediaRecorderRef.current?.stop();
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (RecognitionCtor) {
      try {
        const rec = new RecognitionCtor();
        rec.lang = 'pt-BR';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onresult = (ev) => {
          const transcript = ev.results[0]?.[0]?.transcript || '';
          if (transcript) {
            setTextInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
          }
        };
        rec.onerror = (ev) => {
          setRecordingMode('idle');
          if (ev.error === 'not-allowed') {
            setErrorMsg('Permissão de microfone negada pelo navegador.');
          } else {
            // Fallback to MediaRecorder + Gemini audio transcription
            void startMediaRecorder();
          }
        };
        rec.onend = () => {
          setRecordingMode((curr) => (curr === 'speech' ? 'idle' : curr));
        };
        speechRef.current = rec;
        rec.start();
        setRecordingMode('speech');
        return;
      } catch {
        // Fallback to MediaRecorder below
      }
    }

    await startMediaRecorder();
  };

  const handleSelectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageToJpegBase64(file);
      setImagePreview(compressed.previewUrl);
      setImageBase64(compressed.base64);
      setImageMimeType(compressed.mimeType);
      await callSmartEntryApi({
        imageBase64: compressed.base64,
        imageMimeType: compressed.mimeType,
        text: textInput.trim() || undefined,
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao ler foto.');
    }
  };

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extracted) return;
    setSaving(true);
    try {
      const matchedHorse = extracted.horseName
        ? horses.find((h) => h.name.toLowerCase() === extracted.horseName?.toLowerCase())
        : undefined;

      if (extracted.entryType === 'estoque') {
        await saveInventory({
          name: (extracted.inventoryName || extracted.description).trim(),
          category: extracted.inventoryCategory || 'Ração',
          unit: extracted.inventoryUnit || 'un',
          quantity: Number(extracted.inventoryQuantity) || 1,
          minQuantity: Math.max(1, Math.round((Number(extracted.inventoryQuantity) || 10) * 0.3)),
          supplier: extracted.counterparty?.trim() || undefined,
          unitCost: extracted.amount > 0 ? extracted.amount : undefined,
        });
        if (alsoRecordFinance && extracted.amount > 0) {
          await saveFinance({
            txType: 'Despesa',
            category: extracted.category || 'Nutrição & Feno',
            description: extracted.description,
            amount: extracted.amount,
            dueDate: extracted.dueDate,
            paid: extracted.paid,
            horseId: matchedHorse?.id,
            horseName: matchedHorse?.name,
            counterparty: extracted.counterparty?.trim() || undefined,
          });
        }
        notify('Entrada no estoque registrada com sucesso!');
      } else if (extracted.entryType === 'sanidade') {
        const targetHorse = matchedHorse || horses[0];
        if (targetHorse) {
          await saveHealth({
            horseId: targetHorse.id,
            horseName: targetHorse.name,
            category: extracted.healthCategory || 'Clínico',
            title: extracted.description,
            eventDate: extracted.dueDate,
            cost: extracted.amount > 0 ? extracted.amount : undefined,
            status: 'Em dia',
            professionalName: extracted.counterparty?.trim() || undefined,
          });
        }
        if (alsoRecordFinance && extracted.amount > 0) {
          await saveFinance({
            txType: 'Despesa',
            category: extracted.category || 'Veterinária & Exames',
            description: extracted.description,
            amount: extracted.amount,
            dueDate: extracted.dueDate,
            paid: extracted.paid,
            horseId: targetHorse?.id,
            horseName: targetHorse?.name,
            counterparty: extracted.counterparty?.trim() || undefined,
          });
        }
        notify('Cuidado veterinário salvo com sucesso!');
      } else {
        await saveFinance({
          txType: extracted.txType,
          category: extracted.category || 'Outros',
          description: extracted.description,
          amount: extracted.amount,
          dueDate: extracted.dueDate,
          paid: extracted.paid,
          horseId: matchedHorse?.id,
          horseName: matchedHorse?.name,
          counterparty: extracted.counterparty?.trim() || undefined,
        });
        notify(
          extracted.txType === 'Receita'
            ? 'Dinheiro que entrou registrado!'
            : 'Gasto registrado com sucesso!'
        );
      }

      handleClose();
    } catch (err) {
      const msg = parseFriendlyFirestoreError(err);
      setErrorMsg(msg);
      notify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[#1B4332] dark:text-[#D4A373]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold">Zero Digitação</span>
            </div>
            <h2 className="font-display text-xl font-bold mt-0.5">
              Lançamento Rápido por Voz ou Foto
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Fale o que aconteceu ou fotografe um recibo — o sistema preenche os campos para você conferir.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-neutral-100 dark:bg-[#0D1411] border border-neutral-200 dark:border-neutral-800 mb-4">
          <button
            type="button"
            onClick={() => {
              setTab('voice');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'voice'
                ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>Falar ou Digitar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('photo');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'photo'
                ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>Foto do Recibo / Nota</span>
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!extracted ? (
          tab === 'voice' ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] p-5 text-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  disabled={processing}
                  className={`w-16 h-16 rounded-full flex items-center justify-center transition-colors shadow-md ${
                    recordingMode !== 'idle'
                      ? 'bg-red-600 text-white'
                      : 'bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411]'
                  }`}
                >
                  {recordingMode !== 'idle' ? (
                    <MicOff className="w-7 h-7" />
                  ) : (
                    <Mic className="w-7 h-7" />
                  )}
                </button>
                <div className="text-xs">
                  <p className="font-bold">
                    {recordingMode === 'speech'
                      ? 'Ouvindo sua voz... toque para parar'
                      : recordingMode === 'audio'
                        ? 'Gravando áudio... toque novamente para enviar'
                        : 'Toque no microfone e fale naturalmente'}
                  </p>
                  <p className="text-neutral-500 mt-0.5">
                    Ex: &ldquo;Gastei 150 reais com ração hoje&rdquo;
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Ou escreva em uma frase simples:
                </label>
                <textarea
                  rows={2}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Ex: Paguei 320 reais de ferrageamento do Trovão Real hoje"
                  className="w-full rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] p-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-neutral-500">
                  Toque em um exemplo para testar rápido:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {EXAMPLE_PHRASES.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() => setTextInput(phrase)}
                      className="text-left text-[11px] px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
                    >
                      {phrase}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={processing || !textInput.trim()}
                onClick={() => callSmartEntryApi({ text: textInput.trim() })}
                className="w-full min-h-[44px] rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {processing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Entendendo sua mensagem...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Preencher Automaticamente</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleSelectPhoto}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={processing}
                className="w-full rounded-2xl border-2 border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] p-6 flex flex-col items-center justify-center gap-2.5 hover:border-[#1B4332] dark:hover:border-[#D4A373] transition-colors"
              >
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Recibo selecionado"
                    className="max-h-48 rounded-xl object-contain"
                  />
                ) : (
                  <Upload className="w-8 h-8 text-[#1B4332] dark:text-[#D4A373]" />
                )}
                <span className="text-xs font-bold">
                  {processing
                    ? 'Lendo os dados da foto...'
                    : imagePreview
                      ? 'Trocar foto do recibo / nota'
                      : 'Tirar foto ou escolher recibo da galeria'}
                </span>
                <span className="text-[11px] text-neutral-500">
                  Funciona com notas de ração, veterinário, farmácia e recibos escritos
                </span>
              </button>

              {imageBase64 && !processing && (
                <button
                  type="button"
                  onClick={() =>
                    callSmartEntryApi({
                      imageBase64,
                      imageMimeType,
                      text: textInput.trim() || undefined,
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Analisar Foto Novamente</span>
                </button>
              )}
            </div>
          )
        ) : (
          /* Step 2: Confirm & Edit Auto-filled Fields */
          <form onSubmit={handleConfirmSave} className="space-y-3 text-xs">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-bold text-emerald-800 dark:text-emerald-300">
                  {extracted.summaryMessage}
                </p>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                  Confira os campos abaixo e toque em &ldquo;Confirmar e Salvar&rdquo;.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Onde registrar</label>
                <select
                  value={extracted.entryType}
                  onChange={(e) =>
                    setExtracted({
                      ...extracted,
                      entryType: e.target.value as ExtractedPayload['entryType'],
                    })
                  }
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                >
                  <option value="financeiro">Dinheiro (Entrada / Gasto)</option>
                  <option value="estoque">Entrada no Estoque</option>
                  <option value="sanidade">Saúde / Veterinário</option>
                </select>
              </div>

              {extracted.entryType === 'financeiro' ? (
                <div>
                  <label className="block font-semibold mb-1">Tipo de movimento</label>
                  <select
                    value={extracted.txType}
                    onChange={(e) =>
                      setExtracted({
                        ...extracted,
                        txType: e.target.value as 'Despesa' | 'Receita',
                      })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Despesa">Dinheiro que saiu (Gasto)</option>
                    <option value="Receita">Dinheiro que entrou (Receita)</option>
                  </select>
                </div>
              ) : extracted.entryType === 'estoque' ? (
                <div>
                  <label className="block font-semibold mb-1">Categoria do Estoque</label>
                  <select
                    value={extracted.inventoryCategory || 'Ração'}
                    onChange={(e) =>
                      setExtracted({
                        ...extracted,
                        inventoryCategory: e.target.value as InventoryCategory,
                      })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Ração">Ração</option>
                    <option value="Volumoso/Feno">Volumoso/Feno</option>
                    <option value="Serragem">Serragem</option>
                    <option value="Medicamento">Medicamento</option>
                    <option value="Suplemento">Suplemento</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold mb-1">Tipo de Cuidado</label>
                  <select
                    value={extracted.healthCategory || 'Clínico'}
                    onChange={(e) =>
                      setExtracted({
                        ...extracted,
                        healthCategory: e.target.value as HealthCategory,
                      })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Vacina">Vacina</option>
                    <option value="Vermífugo">Vermífugo</option>
                    <option value="Exame AIE/Mormo">Exame AIE/Mormo</option>
                    <option value="Clínico">Clínico</option>
                    <option value="Ferrageamento">Ferrageamento</option>
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold mb-1">O que foi *</label>
              <input
                type="text"
                required
                value={extracted.description}
                onChange={(e) => setExtracted({ ...extracted, description: e.target.value })}
                className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
              />
            </div>

            {extracted.entryType === 'estoque' && (
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">Quantidade</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={extracted.inventoryQuantity ?? 1}
                    onChange={(e) =>
                      setExtracted({
                        ...extracted,
                        inventoryQuantity: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Unidade</label>
                  <input
                    type="text"
                    value={extracted.inventoryUnit || 'un'}
                    onChange={(e) =>
                      setExtracted({ ...extracted, inventoryUnit: e.target.value })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Valor (R$)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={extracted.amount}
                  onChange={(e) =>
                    setExtracted({ ...extracted, amount: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Data</label>
                <input
                  type="date"
                  required
                  value={extracted.dueDate}
                  onChange={(e) => setExtracted({ ...extracted, dueDate: e.target.value })}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Cavalo (se houver)</label>
                <select
                  value={extracted.horseName || ''}
                  onChange={(e) => setExtracted({ ...extracted, horseName: e.target.value })}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                >
                  <option value="">Geral do Haras</option>
                  {horses.map((h) => (
                    <option key={h.id} value={h.name}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Fornecedor / Pessoa</label>
                <input
                  type="text"
                  value={extracted.counterparty || ''}
                  onChange={(e) => setExtracted({ ...extracted, counterparty: e.target.value })}
                  placeholder="Opcional"
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={extracted.paid}
                  onChange={(e) => setExtracted({ ...extracted, paid: e.target.checked })}
                />
                <span>Já foi pago / recebido</span>
              </label>

              {extracted.entryType !== 'financeiro' && extracted.amount > 0 && (
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer text-[#1B4332] dark:text-[#D4A373]">
                  <input
                    type="checkbox"
                    checked={alsoRecordFinance}
                    onChange={(e) => setAlsoRecordFinance(e.target.checked)}
                  />
                  <span>Também lançar esse gasto no financeiro</span>
                </label>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setExtracted(null)}
                className="min-h-[40px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 font-semibold"
              >
                Refazer
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-bold"
              >
                {saving ? 'Salvando...' : 'Confirmar e Salvar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
