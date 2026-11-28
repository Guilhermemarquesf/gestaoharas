import React, { useEffect, useState } from 'react';
import { WifiOff, X, Wheat, AlertTriangle, CheckCircle2, Loader2, Mic, CloudUpload } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HarasProvider, useHaras } from './context/HarasContext';
import { Sidebar, NAV_ITEMS, SIMPLE_NAV_IDS } from './components/Sidebar';
import { MobileNav } from './components/MobileNav';
import { GlobalSearchBar } from './components/GlobalSearchBar';
import { PWAInstallButton } from './components/PWAInstallModal';
import { SmartEntryModal } from './components/SmartEntryModal';
import { OnboardingModal } from './components/OnboardingModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AuthView } from './views/AuthView';
import { DashboardView } from './views/DashboardView';
import { PlantelView } from './views/PlantelView';
import { ReproducaoView } from './views/ReproducaoView';
import { SanidadeView } from './views/SanidadeView';
import { DocumentosView } from './views/DocumentosView';
import { NutricaoEstoqueView } from './views/NutricaoEstoqueView';
import { TreinamentoView } from './views/TreinamentoView';
import { FinanceiroView } from './views/FinanceiroView';
import { HarasConfigView } from './views/HarasConfigView';
import type { AppModuleId } from './types';

const AppWorkspace: React.FC = () => {
  const {
    user,
    authReady,
    isDemoMode,
    needsEmailVerification,
    activeHaras,
    horses,
    nutrition,
    health,
    loadingData,
    cloudError,
    retryCloudSync,
    enterDemoMode,
    toastMessage,
    toastType,
    exitDemoMode,
    uiMode,
    setUiMode,
    pendingSyncCount,
    syncingOffline,
  } = useHaras();

  const isOnline = useOnlineStatus();
  const [activeModule, setActiveModule] = useState<AppModuleId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [scannedBaiaHorseId, setScannedBaiaHorseId] = useState<string | null>(null);
  const [pendingHorseId, setPendingHorseId] = useState<string | null>(null);
  const [pendingExpenseCategory, setPendingExpenseCategory] = useState<string | null>(null);
  const [smartEntryOpen, setSmartEntryOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const baia = params.get('baia');
    if (baia) {
      setScannedBaiaHorseId(baia);
    }
  }, []);

  useEffect(() => {
    if (uiMode === 'simple' && !SIMPLE_NAV_IDS.includes(activeModule)) {
      setActiveModule('dashboard');
    }
  }, [uiMode, activeModule]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA] dark:bg-[#0D1411]">
        <div className="text-center space-y-2">
          <p className="font-display text-2xl font-bold text-[#1B4332] dark:text-[#D4A373]">
            EquiGestor Haras
          </p>
          <p className="text-xs text-neutral-500">Carregando sistema...</p>
        </div>
      </div>
    );
  }

  const showWorkspace = isDemoMode || (user && !needsEmailVerification);

  if (!showWorkspace) {
    return <AuthView />;
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeModule);
  const currentTitle =
    uiMode === 'simple' && currentNav?.simpleLabel
      ? currentNav.simpleLabel
      : currentNav?.label || 'Visão Geral';
  const scannedHorse = scannedBaiaHorseId
    ? horses.find((h) => h.id === scannedBaiaHorseId)
    : undefined;
  const scannedDiet = scannedBaiaHorseId
    ? nutrition.find((n) => n.horseId === scannedBaiaHorseId)
    : undefined;
  const scannedHealth = scannedBaiaHorseId
    ? health.filter((h) => h.horseId === scannedBaiaHorseId && h.status !== 'Em dia')
    : [];

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex bg-[#F8F9FA] dark:bg-[#0D1411] text-[#14201B] dark:text-[#F1F5F3]">
      <Sidebar
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      <div className="flex-1 flex flex-col min-w-0 w-full max-w-full">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-30 h-14 px-3 sm:px-8 flex items-center justify-between gap-2 sm:gap-3 bg-white/90 dark:bg-[#101A15]/90 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800 max-w-full">
          <div className="flex items-center gap-2 min-w-0 text-sm shrink">
            <span className="font-semibold text-neutral-400 hidden xl:inline truncate max-w-[160px]">
              {activeHaras.name}
            </span>
            <span className="text-neutral-300 dark:text-neutral-700 hidden xl:inline">/</span>
            <span className="font-bold truncate">{currentTitle}</span>
            {loadingData && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1B4332] dark:text-[#D4A373] shrink-0" />
            )}
          </div>

          <GlobalSearchBar
            onSelectHorse={(horseId) => {
              setPendingHorseId(horseId);
              setActiveModule('plantel');
            }}
            onSelectExpenseCategory={(category) => {
              setPendingExpenseCategory(category);
              setActiveModule('financeiro');
            }}
          />

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Simple / Complete Mode Toggle */}
            <div
              role="group"
              aria-label="Alternar modo de visualização"
              className="hidden md:flex items-center p-0.5 rounded-lg bg-neutral-100 dark:bg-[#0D1411] border border-neutral-200 dark:border-neutral-800 text-[11px]"
            >
              <button
                type="button"
                onClick={() => setUiMode('simple')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  uiMode === 'simple'
                    ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                Simples
              </button>
              <button
                type="button"
                onClick={() => setUiMode('complete')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  uiMode === 'complete'
                    ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                Completo
              </button>
            </div>

            {/* Quick Voice / Receipt Photo Entry */}
            <button
              type="button"
              onClick={() => setSmartEntryOpen(true)}
              aria-label="Lançar por voz ou foto"
              className="min-h-[34px] px-2.5 sm:px-3 rounded-lg bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-95 transition-opacity"
            >
              <Mic className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Voz / Foto</span>
            </button>

            {isDemoMode && (
              <button
                type="button"
                onClick={exitDemoMode}
                className="min-h-[34px] px-2.5 sm:px-3 rounded-lg bg-[#D4A373]/20 text-[#8A5A2B] dark:text-[#D4A373] text-[11px] sm:text-xs font-semibold whitespace-nowrap"
              >
                <span className="sm:hidden">Demo</span>
                <span className="hidden sm:inline">Demo · Nuvem</span>
              </button>
            )}
            <div className="hidden xl:block">
              <PWAInstallButton variant="compact" />
            </div>
          </div>
        </header>

        {/* Cloud Sync / Permission Warning Banner */}
        {cloudError && !isDemoMode && (
          <div className="bg-red-600 text-white px-4 py-2.5 text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
              <span className="leading-snug">{cloudError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={retryCloudSync}
                className="min-h-[30px] px-2.5 rounded-lg bg-white/20 hover:bg-white/30 text-white font-semibold whitespace-nowrap"
              >
                Tentar Novamente
              </button>
              <button
                type="button"
                onClick={enterDemoMode}
                className="min-h-[30px] px-2.5 rounded-lg bg-white text-red-700 font-semibold whitespace-nowrap"
              >
                Usar Modo Demo Local
              </button>
            </div>
          </div>
        )}

        {/* Offline / Pending Sync Banner */}
        {!isOnline ? (
          <div className="bg-amber-500 text-white px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 text-center">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Sem internet — Pode lançar normalmente! Tudo fica salvo no aparelho
              {pendingSyncCount > 0 ? ` (${pendingSyncCount} na fila para enviar)` : ''} e sobe quando o sinal voltar.
            </span>
          </div>
        ) : (syncingOffline || pendingSyncCount > 0) && (
          <div className="bg-[#1B4332] text-white px-4 py-1.5 text-xs font-semibold flex items-center justify-center gap-2 text-center">
            <CloudUpload className="w-4 h-4 shrink-0" />
            <span>
              {syncingOffline
                ? 'Sincronizando registros salvos offline com a nuvem...'
                : `${pendingSyncCount} registro(s) aguardando sincronização automática.`}
            </span>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1400px] w-full min-w-0 mx-auto overflow-x-clip">
          {activeModule === 'dashboard' && (
            <DashboardView
              onNavigate={setActiveModule}
              onOpenSmartEntry={() => setSmartEntryOpen(true)}
            />
          )}
          {activeModule === 'plantel' && (
            <PlantelView
              initialSelectedHorseId={pendingHorseId}
              onConsumeInitialHorse={() => setPendingHorseId(null)}
            />
          )}
          {activeModule === 'reproducao' && <ReproducaoView />}
          {activeModule === 'sanidade' && <SanidadeView />}
          {activeModule === 'documentos' && <DocumentosView />}
          {activeModule === 'nutricao' && <NutricaoEstoqueView />}
          {activeModule === 'treinamento' && <TreinamentoView />}
          {activeModule === 'financeiro' && (
            <FinanceiroView
              initialExpenseCategory={pendingExpenseCategory}
              onConsumeInitialExpenseCategory={() => setPendingExpenseCategory(null)}
            />
          )}
          {activeModule === 'configuracoes' && <HarasConfigView />}
        </main>
      </div>

      {/* Subtle Action Feedback Toast */}
      {toastMessage && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-50 pointer-events-none flex justify-center sm:justify-end">
          <div
            className={`pointer-events-auto rounded-xl px-4 py-2.5 shadow-lg flex items-center gap-2 text-xs font-semibold ${
              toastType === 'error'
                ? 'bg-red-600 text-white'
                : 'bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411]'
            }`}
          >
            {toastType === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span className="break-words">{toastMessage}</span>
          </div>
        </div>
      )}

      <MobileNav activeModule={activeModule} onSelectModule={setActiveModule} />

      <SmartEntryModal open={smartEntryOpen} onClose={() => setSmartEntryOpen(false)} />
      <OnboardingModal onNavigate={setActiveModule} />

      {/* QR Code Stall Quick View Overlay (?baia=HORSE_ID) */}
      {scannedHorse && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setScannedBaiaHorseId(null)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373]">
                  Leitura QR da Baia · {scannedHorse.stall || 'Piquete'}
                </p>
                <h2 className="text-xl font-bold mt-0.5">{scannedHorse.name}</h2>
                <p className="text-xs text-neutral-500">
                  {scannedHorse.breed} · {scannedHorse.coat || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScannedBaiaHorseId(null)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0D1411] p-4 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#1B4332] dark:text-[#D4A373]">
                <Wheat className="w-4 h-4" />
                <span>Dieta Diária do Tratador</span>
              </div>
              {scannedDiet ? (
                <>
                  <p>
                    <strong>Ração:</strong> {scannedDiet.feedType} ({scannedDiet.feedKgPerDay} kg/dia)
                  </p>
                  <p>
                    <strong>Feno:</strong> {scannedDiet.hayType || '—'} (
                    {scannedDiet.hayKgPerDay || 0} kg/dia)
                  </p>
                  <p>
                    <strong>Horários:</strong> {scannedDiet.feedingTimes || 'Padrão'}
                  </p>
                  {scannedDiet.supplements && (
                    <p>
                      <strong>Suplementos:</strong> {scannedDiet.supplements}
                    </p>
                  )}
                  {scannedDiet.medicationAlert && (
                    <p className="text-amber-700 dark:text-amber-300 font-semibold">
                      Alerta: {scannedDiet.medicationAlert}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-neutral-500">Nenhuma dieta específica cadastrada para esta baia.</p>
              )}
            </div>

            {scannedHealth.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Atenção Veterinária</span>
                </div>
                {scannedHealth.map((h) => (
                  <p key={h.id}>
                    • {h.category}: {h.title} ({h.status})
                  </p>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setScannedBaiaHorseId(null)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#1B4332] text-white text-xs font-semibold"
            >
              Fechar Ficha da Baia
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <HarasProvider>
        <AppWorkspace />
      </HarasProvider>
    </ErrorBoundary>
  );
}
