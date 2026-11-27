import React from 'react';
import {
  LayoutDashboard,
  Award,
  HeartHandshake,
  Stethoscope,
  FileText,
  Wheat,
  Trophy,
  Wallet,
  Settings,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  LogOut,
  LogIn,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { HARAS_CREST_URL } from '../data/seedData';
import { PWAInstallButton } from './PWAInstallModal';
import type { AppModuleId } from '../types';

export const SIMPLE_NAV_IDS: AppModuleId[] = [
  'dashboard',
  'plantel',
  'sanidade',
  'nutricao',
  'financeiro',
  'configuracoes',
];

export const NAV_ITEMS: {
  id: AppModuleId;
  label: string;
  simpleLabel?: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Visão Geral', simpleLabel: 'Início do Dia', icon: LayoutDashboard },
  { id: 'plantel', label: 'Plantel 360°', simpleLabel: 'Meus Cavalos', icon: Award },
  { id: 'reproducao', label: 'Reprodução', icon: HeartHandshake },
  { id: 'sanidade', label: 'Sanidade & Vet', simpleLabel: 'Saúde & Vacinas', icon: Stethoscope },
  { id: 'documentos', label: 'Documentos & GTA', icon: FileText },
  { id: 'nutricao', label: 'Nutrição & Estoque', simpleLabel: 'Ração & Estoque', icon: Wheat },
  { id: 'treinamento', label: 'Treinos & Provas', icon: Trophy },
  { id: 'financeiro', label: 'Financeiro', simpleLabel: 'Contas & Caixa', icon: Wallet },
  { id: 'configuracoes', label: 'Haras & Equipe', simpleLabel: 'Ajustes do Haras', icon: Settings },
];

interface SidebarProps {
  activeModule: AppModuleId;
  onSelectModule: (id: AppModuleId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelectModule,
  collapsed,
  onToggleCollapse,
}) => {
  const {
    activeHaras,
    harasList,
    setActiveHarasId,
    theme,
    toggleTheme,
    isDemoMode,
    user,
    logout,
    exitDemoMode,
    uiMode,
    setOnboardingOpen,
  } = useHaras();

  const visibleItems =
    uiMode === 'simple'
      ? NAV_ITEMS.filter((item) => SIMPLE_NAV_IDS.includes(item.id))
      : NAV_ITEMS;

  return (
    <aside
      className={`hidden lg:flex flex-col shrink-0 bg-[#1B4332] dark:bg-[#10241B] text-[#F8F9FA] border-r border-[#143326] dark:border-neutral-800 transition-transform duration-200 ${
        collapsed ? 'w-[78px]' : 'w-[264px]'
      }`}
    >
      {/* Brand & Collapse */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={activeHaras.logoUrl || HARAS_CREST_URL}
            alt={activeHaras.name}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover border border-[#D4A373]/50 shrink-0"
          />
          {!collapsed && (
            <span className="font-display text-xl font-bold tracking-tight text-white truncate">
              EquiGestor
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors shrink-0"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Multi-Haras Switcher */}
      {!collapsed && (
        <div className="px-4 py-3 border-b border-white/10">
          <label className="block text-[11px] font-medium text-[#D4A373] mb-1">
            Haras Ativo
          </label>
          <select
            value={activeHaras.id}
            onChange={(e) => setActiveHarasId(e.target.value)}
            className="w-full rounded-lg bg-white/10 border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none focus:ring-1 focus:ring-[#D4A373]"
          >
            {harasList.map((h) => (
              <option key={h.id} value={h.id} className="text-neutral-900">
                {h.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          const displayLabel =
            uiMode === 'simple' && item.simpleLabel ? item.simpleLabel : item.label;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectModule(item.id)}
              title={collapsed ? displayLabel : undefined}
              className={`w-full min-h-[42px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#D4A373] text-[#14201B] font-semibold'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              } ${collapsed ? 'justify-center px-0' : ''}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{displayLabel}</span>}
            </button>
          );
        })}
      </nav>

      {/* Bottom Utilities */}
      <div className="p-3 border-t border-white/10 space-y-2">
        {!collapsed && <PWAInstallButton variant="sidebar" />}
        {!collapsed && (
          <button
            type="button"
            onClick={() => setOnboardingOpen(true)}
            className="w-full min-h-[36px] px-3 rounded-xl border border-white/15 hover:bg-white/10 text-xs font-medium text-white/85 flex items-center justify-center transition-colors"
          >
            Guia Inicial (3 passos)
          </button>
        )}

        <div className={`flex items-center gap-2 ${collapsed ? 'flex-col' : ''}`}>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Alternar tema claro ou escuro"
            className="flex-1 min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[#D4A373]" /> : <Moon className="w-4 h-4 text-[#D4A373]" />}
            {!collapsed && <span>{theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}</span>}
          </button>

          {isDemoMode || !user ? (
            <button
              type="button"
              onClick={exitDemoMode}
              title="Conectar Conta Firebase"
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4 text-[#D4A373]" />
              {!collapsed && <span>Conectar</span>}
            </button>
          ) : (
            <button
              type="button"
              onClick={logout}
              title="Sair da conta"
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              {!collapsed && <span>Sair</span>}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
