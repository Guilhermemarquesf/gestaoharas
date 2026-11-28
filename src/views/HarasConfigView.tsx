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
  ClipboardCopy,
  Link2,
  Info,
  Mail,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { HARAS_CREST_URL } from '../data/seedData';
import { parseFriendlyFirestoreError } from '../lib/firebase';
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
    createTeamInvite,
    sendTeamInviteEmail,
    deleteOrLeaveHaras,
    updateMemberRole,
    removeMember,
    user,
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
  const [savingProfile, setSavingProfile] = useState(false);
  const [creatingHaras, setCreatingHaras] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [inviteRole, setInviteRole] = useState<Exclude<MemberRole, 'Proprietario'>>('Veterinario');
  const [creatingTeamInvite, setCreatingTeamInvite] = useState(false);
  const [teamInviteLink, setTeamInviteLink] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [sendingInviteEmail, setSendingInviteEmail] = useState(false);
  const canCreateTeamInvite = !isDemoMode && user?.uid === activeHaras.ownerId;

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
    if (name.trim().length < 2) {
      notify('O nome do haras precisa ter pelo menos 2 caracteres.', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await updateHaras({
        name: name.trim(),
        cnpjCpf: cnpjCpf.trim(),
        location: location.trim(),
        fixedCostPerHorse: Math.max(0, Math.min(1000000, Number(fixedCost) || 0)),
      });
      setSavedBanner(true);
      notify('Alterações do haras salvas!');
      setTimeout(() => setSavedBanner(false), 2500);
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateHaras = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newHarasName.trim().length < 2) {
      notify('Informe um nome com pelo menos 2 caracteres para o novo haras.', 'error');
      return;
    }
    setCreatingHaras(true);
    try {
      await createHaras({
        name: newHarasName.trim(),
        location: newHarasLoc.trim(),
        fixedCostPerHorse: 0,
      });
      setNewHarasName('');
      setNewHarasLoc('');
      notify('Novo haras criado com sucesso!');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setCreatingHaras(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim() || !memberEmail.trim()) return;
    setAddingMember(true);
    try {
      await addMember({
        displayName: memberName.trim(),
        email: memberEmail.trim(),
        role: memberRole,
      });
      setMemberName('');
      setMemberEmail('');
      notify('Colaborador adicionado à equipe.');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setAddingMember(false);
    }
  };

  const handleCreateTeamInvite = async () => {
    setCreatingTeamInvite(true);
    try {
      const code = await createTeamInvite(inviteRole);
      const url = new URL(window.location.href);
      url.search = '';
      url.hash = '';
      url.searchParams.set('invite', code);
      const link = url.toString();
      setTeamInviteLink(link);
      try {
        await navigator.clipboard.writeText(link);
        notify('Link de convite copiado. Ele expira em 7 dias e só pode ser usado uma vez.');
      } catch {
        notify('Link gerado, mas não foi possível copiá-lo. Copie o endereço exibido abaixo.', 'error');
      }
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setCreatingTeamInvite(false);
    }
  };

  const handleCopyTeamInvite = async () => {
    try {
      await navigator.clipboard.writeText(teamInviteLink);
      notify('Link de convite copiado.');
    } catch {
      notify('Não foi possível copiar o link neste navegador.', 'error');
    }
  };

  const handleSendTeamInviteEmail = async () => {
    if (!inviteEmail.trim()) {
      notify('Informe o e-mail do convidado.', 'error');
      return;
    }
    setSendingInviteEmail(true);
    try {
      await sendTeamInviteEmail(inviteEmail.trim(), inviteRole);
      setInviteEmail('');
      notify('Convite enviado por e-mail! (Atenção: o plano gratuito Spark do Firebase permite até 5 e-mails/dia e exige o provedor Email Link ativado no Console).');
    } catch (err) {
      notify(parseFriendlyFirestoreError(err), 'error');
    } finally {
      setSendingInviteEmail(false);
    }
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
                minLength={2}
                maxLength={100}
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
                  maxLength={30}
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
                  max={1000000}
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
                maxLength={120}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-3"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[40px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold disabled:opacity-60"
            >
              {savingProfile ? 'Salvando...' : 'Salvar Alterações'}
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
            {harasList.map((h) => {
              const isOwner = h.ownerId === user?.uid;
              return (
                <div key={h.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold">{h.name}</p>
                    <p className="text-xs text-neutral-500">{h.location || 'Sem localização'}</p>
                  </div>
                  <div className="flex items-center gap-2">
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
                    <button
                      type="button"
                      title={isOwner ? 'Excluir Haras' : 'Sair do Haras'}
                      onClick={async () => {
                        const msg = isOwner
                          ? `Tem certeza que deseja excluir o haras "${h.name}"? Todos os registros serão apagados.`
                          : `Deseja sair do haras "${h.name}"?`;
                        if (window.confirm(msg)) {
                          try {
                            await deleteOrLeaveHaras(h.id);
                            notify(isOwner ? 'Haras excluído com sucesso.' : 'Você saiu do Haras.');
                          } catch (err) {
                            notify(parseFriendlyFirestoreError(err), 'error');
                          }
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:text-red-600 hover:border-red-500/40 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isOwner ? 'Excluir Haras' : 'Sair do Haras'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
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
              disabled={creatingHaras}
              className="min-h-[38px] px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{creatingHaras ? 'Criando...' : 'Criar Novo Haras'}</span>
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

        <div className="p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
          <div className="space-y-0.5">
            <p className="font-semibold">Como funciona o convite da equipe:</p>
            <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
              O sistema não envia e-mails automáticos. Gere um link individual acima e envie ao convidado pelo WhatsApp ou e-mail. Ele confirma o e-mail pelo link para entrar no Haras; o convite expira em 7 dias e só pode ser usado uma vez.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#D4A373]/40 bg-[#D4A373]/10 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373]" />
            <h3 className="text-sm font-bold">Convite para a equipe</h3>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Gere um link individual de uso único, válido por 7 dias. O membro confirma o e-mail para entrar no Haras.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              aria-label="Papel do membro convidado"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Exclude<MemberRole, 'Proprietario'>)}
              className="min-h-[40px] flex-1 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D1411] px-3 text-xs font-semibold"
            >
              <option value="Veterinario">Veterinário</option>
              <option value="Tratador">Tratador / Peão</option>
              <option value="Financeiro">Financeiro</option>
            </select>
            <button
              type="button"
              onClick={handleCreateTeamInvite}
              disabled={!canCreateTeamInvite || creatingTeamInvite}
              className="min-h-[40px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <ClipboardCopy className="w-4 h-4" />
              {creatingTeamInvite ? 'Gerando...' : 'Gerar link e copiar'}
            </button>
          </div>
          {!canCreateTeamInvite && (
            <p className="text-xs text-neutral-500">
              Apenas o proprietário do Haras pode gerar convites na nuvem.
            </p>
          )}
          {teamInviteLink && (
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                readOnly
                aria-label="Link do convite"
                value={teamInviteLink}
                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D1411] px-3 text-xs"
              />
              <button
                type="button"
                onClick={handleCopyTeamInvite}
                className="min-h-[40px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <ClipboardCopy className="w-4 h-4" />
                Copiar novamente
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-[#D4A373]/20 space-y-2">
            <p className="text-xs font-semibold">Enviar convite diretamente por e-mail:</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                placeholder="E-mail do convidado"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="min-h-[40px] flex-1 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D1411] px-3 text-xs"
              />
              <button
                type="button"
                onClick={handleSendTeamInviteEmail}
                disabled={!canCreateTeamInvite || sendingInviteEmail}
                className="min-h-[40px] px-4 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Mail className="w-4 h-4" />
                {sendingInviteEmail ? 'Enviando...' : 'Enviar por E-mail'}
              </button>
            </div>
            <p className="text-[10px] text-neutral-500">
              Nota: O e-mail automático (no-reply) do Firebase pode ser configurado em português no Console do Firebase (Authentication → Templates → Link de e-mail), definindo o nome do remetente como "Gestão Aras Pro 2026" e o assunto informando sobre a entrada na plataforma. Limite de 5 e-mails/dia no plano Spark gratuito.
            </p>
          </div>
        </div>

        <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl">
          {members.map((m) => {
            const isOwnerRow = m.uid === activeHaras.ownerId || m.id === activeHaras.ownerId;
            const isPending = m.status !== 'active';
            return (
              <div
                key={m.id}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold">{m.displayName}</p>
                    {isPending ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                        Convite pendente
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        Ativo
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {m.email}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={m.role}
                    disabled={isOwnerRow}
                    onChange={async (e) => {
                      try {
                        await updateMemberRole(m.id, e.target.value as MemberRole);
                        notify('Permissão atualizada.');
                      } catch (err) {
                        notify(parseFriendlyFirestoreError(err), 'error');
                      }
                    }}
                    className="min-h-[36px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] px-2.5 text-xs font-semibold disabled:opacity-70"
                  >
                    <option value="Proprietario">Proprietário</option>
                    <option value="Veterinario">Veterinário</option>
                    <option value="Tratador">Tratador / Peão</option>
                    <option value="Financeiro">Financeiro</option>
                  </select>
                  {!isOwnerRow && m.role !== 'Proprietario' && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await removeMember(m.id);
                          notify('Colaborador removido da equipe.');
                        } catch (err) {
                          notify(parseFriendlyFirestoreError(err), 'error');
                        }
                      }}
                      aria-label="Remover membro"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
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
            disabled={addingMember}
            className="min-h-[40px] rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>{addingMember ? 'Adicionando...' : 'Adicionar à Equipe'}</span>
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
