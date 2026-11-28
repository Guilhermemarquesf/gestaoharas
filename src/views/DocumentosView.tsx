import React, { useMemo, useState } from 'react';
import {
  Plus,
  FileText,
  Truck,
  Upload,
  Trash2,
  X,
  ExternalLink,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { parseFriendlyFirestoreError } from '../lib/firebase';
import type { DocType } from '../types';

export const DocumentosView: React.FC = () => {
  const { documents, horses, activeHaras, isDemoMode, saveDocument, deleteDocument, notify } = useHaras();

  const [typeFilter, setTypeFilter] = useState<'Todos' | DocType>('Todos');
  const [modalOpen, setModalOpen] = useState(false);

  const [horseName, setHorseName] = useState('');
  const [docType, setDocType] = useState<DocType>('GTA');
  const [title, setTitle] = useState('');
  const [gtaNumber, setGtaNumber] = useState('');
  const [movementDirection, setMovementDirection] = useState<'Saída' | 'Entrada' | 'Arquivo'>('Saída');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [truckPlate, setTruckPlate] = useState('');
  const [driverName, setDriverName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const filtered = useMemo(
    () => (typeFilter === 'Todos' ? documents : documents.filter((d) => d.docType === typeFilter)),
    [documents, typeFilter]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (file && !['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadError('Use um PDF ou uma imagem JPG, PNG ou WebP.');
      return;
    }
    if (file && file.size > 5 * 1024 * 1024) {
      setUploadError('O arquivo deve ter no máximo 5 MB.');
      return;
    }
    if (file && !isDemoMode) {
      setUploadError('Anexos exigem Firebase Storage, desativado para evitar custos. Você ainda pode salvar o registro sem o arquivo.');
      setFile(null);
      return;
    }
    setUploading(true);
    try {
      let fileUrl: string | undefined;
      let fileName = file?.name;

      if (file) fileUrl = URL.createObjectURL(file);

      const matchedHorse = horses.find((h) => h.name === horseName);

      await saveDocument({
        horseId: matchedHorse?.id,
        horseName: horseName.trim() || horses[0]?.name || 'Plantel Geral',
        docType,
        title: title.trim(),
        gtaNumber: gtaNumber.trim() || undefined,
        movementDirection,
        issueDate,
        expiryDate: expiryDate || undefined,
        origin: origin.trim() || undefined,
        destination: destination.trim() || undefined,
        truckPlate: truckPlate.trim().toUpperCase() || undefined,
        driverName: driverName.trim() || undefined,
        fileUrl,
        fileName,
        notes: notes.trim() || undefined,
      });

      setModalOpen(false);
      setTitle('');
      setGtaNumber('');
      setFile(null);
      setNotes('');
      notify('Documento registrado com sucesso.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDocument(id);
      notify('Documento removido.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Documentação Legal, GTA & Transporte
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Arquivo digital de GTAs, registros genealógicos, passaportes, AIE/Mormo e movimentações de caminhão
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setHorseName(horses[0]?.name || '');
            setOrigin(activeHaras.name);
            setModalOpen(true);
          }}
          className="min-h-[44px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar GTA / Documento</span>
        </button>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 w-fit overflow-x-auto max-w-full no-scrollbar">
        {(
          [
            'Todos',
            'GTA',
            'Registro Genealógico',
            'Passaporte Equestre',
            'Atestado AIE/Mormo',
            'Nota Fiscal',
          ] as const
        ).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              typeFilter === t
                ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
          Nenhum documento ou GTA registrado ainda.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="font-semibold text-[#1B4332] dark:text-[#D4A373]">
                    {doc.docType}
                    {doc.movementDirection && doc.movementDirection !== 'Arquivo'
                      ? ` · ${doc.movementDirection}`
                      : ''}
                  </span>
                  <span className="font-mono-num">Emissão {doc.issueDate}</span>
                </div>

                <h3 className="text-base font-bold leading-snug">{doc.title}</h3>
                <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Animal: {doc.horseName}
                  {doc.gtaNumber ? ` · GTA Nº ${doc.gtaNumber}` : ''}
                  {doc.expiryDate ? ` · Validade ${doc.expiryDate}` : ''}
                </p>

                {(doc.origin || doc.destination || doc.truckPlate) && (
                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400 space-y-1">
                    {doc.origin && (
                      <p className="flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {doc.origin} → {doc.destination || '—'}
                        </span>
                      </p>
                    )}
                    {(doc.truckPlate || doc.driverName) && (
                      <p className="font-mono-num">
                        Placa: {doc.truckPlate || '—'} · Motorista: {doc.driverName || '—'}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-neutral-500 truncate">
                  <FileText className="w-4 h-4 shrink-0 text-[#1B4332] dark:text-[#D4A373]" />
                  <span className="truncate">{doc.fileName || 'Documento registrado'}</span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {doc.fileUrl && (
                    <a
                      href={doc.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[34px] px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Abrir</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(doc.id)}
                    aria-label="Excluir documento"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Novo Documento / Movimentação GTA</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tipo de Documento</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as DocType)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="GTA">GTA (Guia de Trânsito Animal)</option>
                    <option value="Registro Genealógico">Registro Genealógico</option>
                    <option value="Passaporte Equestre">Passaporte Equestre</option>
                    <option value="Atestado AIE/Mormo">Atestado AIE/Mormo</option>
                    <option value="Nota Fiscal">Nota Fiscal</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Animal *</label>
                  <input
                    type="text"
                    required
                    list="doc-horses"
                    value={horseName}
                    onChange={(e) => setHorseName(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                  <datalist id="doc-horses">
                    {horses.map((h) => (
                      <option key={h.id} value={h.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Título / Descrição *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: GTA Saída para Exposição Nacional"
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Movimentação</label>
                  <select
                    value={movementDirection}
                    onChange={(e) =>
                      setMovementDirection(e.target.value as 'Saída' | 'Entrada' | 'Arquivo')
                    }
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  >
                    <option value="Saída">Saída</option>
                    <option value="Entrada">Entrada</option>
                    <option value="Arquivo">Arquivo Interno</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Nº da GTA</label>
                  <input
                    type="text"
                    value={gtaNumber}
                    onChange={(e) => setGtaNumber(e.target.value)}
                    placeholder="SP-2026-0001"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Validade</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Origem</label>
                  <input
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Destino</label>
                  <input
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="Parque de Exposições / Clínica / Haras"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Placa do Caminhão / Reboque</label>
                  <input
                    type="text"
                    value={truckPlate}
                    onChange={(e) => setTruckPlate(e.target.value)}
                    placeholder="ABC-1D23"
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Motorista / Transportadora</label>
                  <input
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Anexar PDF ou Foto (Opcional)</label>
                <label
                  className={`flex items-center justify-center gap-2 min-h-[48px] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 ${
                    isDemoMode
                      ? 'cursor-pointer hover:bg-neutral-50 dark:hover:bg-[#0D1411]'
                      : 'cursor-not-allowed opacity-50'
                  }`}
                >
                  <Upload className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373]" />
                  <span>
                    {file ? file.name : isDemoMode ? 'Selecionar PDF ou imagem do documento' : 'Anexo indisponível sem Storage'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={!isDemoMode || uploading}
                    onChange={(e) => {
                      setUploadError(null);
                      setFile(e.target.files?.[0] || null);
                    }}
                  />
                </label>
                <p className="mt-1 text-[10px] text-neutral-500">
                  {isDemoMode
                    ? 'Anexos de demonstração ficam apenas nesta sessão do navegador e não sincronizam.'
                    : 'Para evitar custos, arquivos não são enviados ao Firebase; os dados do documento podem ser salvos sem anexo.'}
                </p>
                {uploadError && (
                  <p className="mt-1.5 text-[11px] font-medium text-red-600 dark:text-red-400">
                    {uploadError}
                  </p>
                )}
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
                  disabled={uploading}
                  className="min-h-[40px] px-5 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold disabled:opacity-50"
                >
                  {uploading ? 'Enviando...' : 'Salvar Documento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
