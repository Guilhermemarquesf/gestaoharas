import React, { useEffect, useState } from 'react';
import {
  Building2,
  Users,
  Plus,
  Trash2,
  CheckCircle2,
  RotateCcw,
  Sun,
  Moon,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { HARAS_CREST_URL } from '../data/seedData';
import { PWAInstallButton } from '../components/PWAInstallModal';
import type { MemberRole } from '../types';

export const HarasConfigView: React.FC = () => {
  const {
    activeHaras,
    harasList,
    setActiveHarasId,
    updateHaras,
    createHaras,
    members,
    addMember,
    updateMemberRole,
    removeMember,
    theme,
    toggleTheme,
    isDemoMode,
    resetDemoData,
    notify,
    setOnboardingOpen,
  } = useHaras();

  const [name, setName] = useState(activeHaras.name);
  const [cnpjCpf, setCnpjCpf] = useState(activeHaras.cnpjCpf || '');
  const [location, setLocation] = useState(activeHaras.location || '');
  const [fixedCost, setFixedCost] = useState(String(activeHaras.fixedCostPerHorse));
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    setName(activeHaras.name);
    setCnpjCpf(activeHaras.cnpjCpf || '');
    setLocation(activeHaras.location || '');
    setFixedCost(String(activeHaras.fixedCostPerHorse));
  }, [activeHaras.id, activeHaras.name, activeHaras.cnpjCpf, activeHaras.location, activeHaras.fixedCostPerHorse]);

  const [newHarasName, setNewHarasName] = useState('');
  const [newHarasLoc, setNewHarasLoc] = useState('');

  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<MemberRole>('Veterinario');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateHaras({
      name: name.trim(),
      cnpjCpf: cnpjCpf.trim(),
      location: location.trim(),
      fixedCostPerHorse: Number(fixedCost) || 0,
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  const handleCreateHaras = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHarasName.trim()) return;
    await createHaras({
      name: newHarasName.trim(),
      location: newHarasLoc.trim(),
      fixedCostPerHorse: 1200,
    });
    setNewHarasName('');
    setNewHarasLoc('');
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim() || !memberEmail.trim()) return;
    await addMember({
      displayName: memberName.trim(),
      email: memberEmail.trim(),
      role: memberRole,
    });
    setMemberName('');
    setMemberEmail('');
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Configurações do Haras & Equipe
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Gerencie múltiplas propriedades, rateio de custo fixo, permissões de equipe e instalação PWA
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnboardingOpen(true)}
            className="min-h-[40px] px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold whitespace-nowrap"
          >
            Refazer Guia Inicial
          </button>
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[40px] px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'Tema Claro' : 'Tema Escuro'}</span>
          </button>
        </div>
      </div>

      {/* Multi-Haras Switcher + Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-6 space-y-4">
          <div className="flex items-center gap-3">
            <img
              src={activeHaras.logoUrl || HARAS_CREST_URL}
              alt={activeHaras.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover border border-[#D4A373]/40"
            />
            <div>
              <h2 className="text-base font-bold">Dados Cadastrais do Haras</h2>
              <p className="text-xs text-neutral-500">Isolamento multi-tenant em nuvem</p>
            </div>
          </div>

          {savedBanner && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>Dados do Haras atualizados com sucesso.</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Nome do Haras *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">CNPJ / CPF</label>
                <input
                  type="text"
                  value={cnpjCpf}
                  onChange={(e) => setCnpjCpf(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Custo Fixo Mensal / Cavalo (R$)</label>
                <input
                  type="number"
                  min={0}
                  value={fixedCost}
                  onChange={(e) => setFixedCost(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Localização</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold"
            >
              Salvar Alterações
            </button>
          </form>
        </div>

        {/* Multi-Haras List & Creation */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#1B4332] dark:text-[#D4A373]" />
            <h2 className="text-base font-bold">Meus Haras (Multi-Unidade)</h2>
          </div>

          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl">
            {harasList.map((h) => (
              <div key={h.id} className="p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">{h.name}</p>
                  <p className="text-xs text-neutral-500">{h.location || 'Sem localização'}</p>
                </div>
                {h.id === activeHaras.id ? (
                  <span className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373]">
                    Ativo
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveHarasId(h.id);
                      setName(h.name);
                      setCnpjCpf(h.cnpjCpf || '');
                      setLocation(h.location || '');
                      setFixedCost(String(h.fixedCostPerHorse));
                    }}
                    className="text-xs font-semibold underline"
                  >
                    Selecionar
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateHaras} className="pt-2 space-y-2.5 text-xs">
            <p className="font-semibold">Cadastrar Nova Unidade / Haras</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Nome do novo haras"
                value={newHarasName}
                onChange={(e) => setNewHarasName(e.target.value)}
                className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
              />
              <input
                type="text"
                placeholder="Cidade / UF"
                value={newHarasLoc}
                onChange={(e) => setNewHarasLoc(e.target.value)}
                className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
              />
            </div>
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Criar Novo Haras</span>
            </button>
          </form>
        </div>
      </div>

      {/* Team & RBAC */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-[#1B4332] dark:text-[#D4A373]" />
          <h2 className="text-base font-bold">Equipe & Permissões de Acesso</h2>
        </div>

        <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl">
          {members.map((m) => (
            <div
              key={m.id}
              className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold">{m.displayName}</p>
                <p className="text-xs text-neutral-500">
                  {m.email} · {m.status === 'active' ? 'Ativo' : 'Convite pendente'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={m.role}
                  onChange={(e) => updateMemberRole(m.id, e.target.value as MemberRole)}
                  className="min-h-[36px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-2.5 text-xs font-semibold"
                >
                  <option value="Proprietario">Proprietário</option>
                  <option value="Veterinario">Veterinário</option>
                  <option value="Tratador">Tratador / Peão</option>
                  <option value="Financeiro">Financeiro</option>
                </select>
                {m.role !== 'Proprietario' && (
                  <button
                    type="button"
                    onClick={() => removeMember(m.id)}
                    aria-label="Remover membro"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddMember} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
          <input
            type="text"
            required
            placeholder="Nome do colaborador"
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
            className="min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
          />
          <input
            type="email"
            required
            placeholder="E-mail de acesso"
            value={memberEmail}
            onChange={(e) => setMemberEmail(e.target.value)}
            className="min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
          />
          <select
            value={memberRole}
            onChange={(e) => setMemberRole(e.target.value as MemberRole)}
            className="min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3 font-semibold"
          >
            <option value="Veterinario">Veterinário</option>
            <option value="Tratador">Tratador / Peão</option>
            <option value="Financeiro">Financeiro</option>
            <option value="Proprietario">Proprietário</option>
          </select>
          <button
            type="submit"
            className="min-h-[40px] rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Adicionar à Equipe</span>
          </button>
        </form>
      </div>

      {isDemoMode && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-bold">Restaurar Dados de Demonstração</p>
            <p className="text-xs text-neutral-500">
              Recarrega o plantel e registros de exemplo originais no armazenamento local.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetDemoData();
              notify('Dados de demonstração restaurados.');
            }}
            className="min-h-[40px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restaurar Seed</span>
          </button>
        </div>
      )}
    </div>
  );
};
