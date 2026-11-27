import React, { useState } from 'react';
import {
  LayoutDashboard,
  Award,
  HeartHandshake,
  Stethoscope,
  Wallet,
  Grid,
  X,
  Sun,
  Moon,
  LogOut,
  LogIn,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { NAV_ITEMS, SIMPLE_NAV_IDS } from './Sidebar';
import { PWAInstallButton } from './PWAInstallModal';
import type { AppModuleId } from '../types';

interface MobileNavProps {
  activeModule: AppModuleId;
  onSelectModule: (id: AppModuleId) => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeModule,
  onSelectModule,
}) => {
  const {
    theme,
    toggleTheme,
    isDemoMode,
    user,
    exitDemoMode,
    logout,
    uiMode,
    setUiMode,
    setOnboardingOpen,
  } = useHaras();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const primaryTabs: { id: AppModuleId; label: string; icon: React.FC<{ className?: string }> }[] =
    uiMode === 'simple'
      ? [
          { id: 'dashboard', label: 'Início', icon: LayoutDashboard },
          { id: 'plantel', label: 'Cavalos', icon: Award },
          { id: 'sanidade', label: 'Saúde', icon: Stethoscope },
          { id: 'financeiro', label: 'Caixa', icon: Wallet },
        ]
      : [
          { id: 'dashboard', label: 'Início', icon: LayoutDashboard },
          { id: 'plantel', label: 'Plantel', icon: Award },
          { id: 'reproducao', label: 'Reprodução', icon: HeartHandshake },
          { id: 'sanidade', label: 'Sanidade', icon: Stethoscope },
        ];

  const visibleItems =
    uiMode === 'simple'
      ? NAV_ITEMS.filter((item) => SIMPLE_NAV_IDS.includes(item.id))
      : NAV_ITEMS;

  const isSecondaryActive = !primaryTabs.some((t) => t.id === activeModule);

  return (
    <>
      <nav
        aria-label="Navegação Mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 w-full max-w-full overflow-hidden bg-white/95 dark:bg-[#101A15]/95 backdrop-blur-md border-t border-neutral-200 dark:border-neutral-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center w-full">
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onSelectModule(tab.id);
                  setDrawerOpen(false);
                }}
                className={`min-h-[44px] min-w-0 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-[#1B4332] dark:text-[#D4A373]'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[10px] font-semibold tracking-tight truncate max-w-full">
                  {tab.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className={`min-h-[44px] min-w-0 px-0.5 flex flex-col items-center justify-center gap-1 transition-colors ${
              isSecondaryActive
                ? 'text-[#1B4332] dark:text-[#D4A373]'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <Grid className="w-5 h-5 shrink-0" />
            <span className="text-[10px] font-semibold tracking-tight truncate max-w-full">
              Módulos
            </span>
          </button>
        </div>
      </nav>

      {/* Mobile Bottom Sheet Menu */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white dark:bg-[#141F1A] border-t border-neutral-200 dark:border-neutral-800 p-5 pb-8 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto mb-4" />
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#14201B] dark:text-[#F1F5F3]">
                {uiMode === 'simple' ? 'Menu Essencial' : 'Todos os Módulos do Haras'}
              </h3>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fechar menu"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Simple vs Complete Switch inside Drawer */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#0D1411] border border-neutral-200 dark:border-neutral-800 mb-4 text-xs">
              <button
                type="button"
                onClick={() => setUiMode('simple')}
                className={`min-h-[36px] rounded-lg font-semibold transition-colors ${
                  uiMode === 'simple'
                    ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                    : 'text-neutral-500'
                }`}
              >
                Modo Simples
              </button>
              <button
                type="button"
                onClick={() => setUiMode('complete')}
                className={`min-h-[36px] rounded-lg font-semibold transition-colors ${
                  uiMode === 'complete'
                    ? 'bg-white dark:bg-[#1B4332] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                    : 'text-neutral-500'
                }`}
              >
                Modo Completo
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                const displayLabel =
                  uiMode === 'simple' && item.simpleLabel ? item.simpleLabel : item.label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectModule(item.id);
                      setDrawerOpen(false);
                    }}
                    className={`min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#1B4332] border-[#1B4332] text-white dark:bg-[#D4A373] dark:border-[#D4A373] dark:text-[#0D1411]'
                        : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{displayLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <PWAInstallButton variant="primary" />
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setOnboardingOpen(true);
                }}
                className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
              >
                Abrir Guia Inicial (3 passos)
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold flex items-center justify-center gap-2"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>{theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}</span>
                </button>
                {isDemoMode || !user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      exitDemoMode();
                    }}
                    className="min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Conectar Conta</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={logout}
                    className="min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sair</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
