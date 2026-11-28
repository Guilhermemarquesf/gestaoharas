import React, { useEffect, useMemo, useState } from 'react';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
  Compass,
  Loader2,
} from 'lucide-react';
import { useHaras } from '../context/HarasContext';
import { HARAS_CREST_URL, HERO_BANNER_URL } from '../data/seedData';
import { PWAInstallButton } from '../components/PWAInstallModal';

type AuthTab = 'login' | 'register' | 'reset';

function getPasswordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score;
}

export const AuthView: React.FC = () => {
  const {
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    resetPassword,
    enterDemoMode,
    needsEmailVerification,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
    validateTeamInvite,
    user,
    theme,
    toggleTheme,
  } = useHaras();

  const [tab, setTab] = useState<AuthTab>('login');
  const [inviteCode] = useState(() => new URLSearchParams(window.location.search).get('invite')?.trim() || '');
  const [inviteStatus, setInviteStatus] = useState<'none' | 'loading' | 'valid' | 'invalid' | 'error'>(
    inviteCode ? 'loading' : 'none'
  );
  const [inviteRole, setInviteRole] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!inviteCode) return;
    let cancelled = false;
    void validateTeamInvite(inviteCode)
      .then((invite) => {
        if (cancelled) return;
        if (!invite) {
          setInviteStatus('invalid');
          return;
        }
        setInviteRole(invite.role);
        setInviteStatus('valid');
        setTab('register');
      })
      .catch(() => {
        if (cancelled) return;
        setInviteStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [inviteCode, validateTeamInvite]);

  const pwScore = useMemo(() => getPasswordStrength(password), [password]);
  const pwLabels = ['Muito fraca', 'Fraca', 'Razoável', 'Forte', 'Excelente'];
  const pwColors = ['bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-emerald-600', 'bg-[#1B4332]'];

  const mapFirebaseAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'O login por E-mail/Senha ainda não foi ativado no Console do Firebase (Authentication → Sign-in method → E-mail/senha). Use o botão "Entrar com Google" ou ative-o no painel.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'E-mail ou senha incorretos. Verifique seus dados ou recupere a senha.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'Este e-mail já está cadastrado. Tente fazer login.';
    }
    if (code === 'auth/weak-password') {
      return 'A senha deve ter no mínimo 6 caracteres.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'A janela de login do Google foi fechada antes da conclusão.';
    }
    if (code === 'auth/unauthorized-domain') {
      return `O domínio "${window.location.hostname}" não está autorizado para autenticação neste projeto Firebase. Adicione-o em Authentication → Settings → Authorized domains no Console do Firebase e tente novamente.`;
    }
    return err instanceof Error ? err.message : 'Não foi possível autenticar. Tente novamente.';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      if (tab === 'login') {
        await loginWithEmail(email.trim(), password, inviteStatus === 'valid' ? inviteCode : undefined);
      } else if (tab === 'register') {
        if (pwScore < 2) {
          setErrorMsg('Escolha uma senha mais forte (mínimo 8 caracteres, letras maiúsculas ou números).');
          setBusy(false);
          return;
        }
        await registerWithEmail(
          name,
          email.trim(),
          password,
          inviteStatus === 'valid' ? inviteCode : undefined
        );
        setInfoMsg(
          inviteStatus === 'valid'
            ? 'Conta criada! Confirme seu e-mail para concluir a entrada na equipe.'
            : 'Conta criada! Enviamos um link de confirmação para o seu e-mail.'
        );
      } else {
        await resetPassword(email.trim());
        setInfoMsg('Enviamos as instruções de redefinição de senha para o seu e-mail.');
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await loginWithGoogle(inviteStatus === 'valid' ? inviteCode : undefined);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col lg:flex-row bg-[#F8F9FA] dark:bg-[#0D1411] text-[#14201B] dark:text-[#F1F5F3]">
      {/* Left Hero Visual Column */}
      <div className="relative w-full lg:w-[54%] min-h-[300px] lg:min-h-screen flex flex-col justify-between overflow-hidden bg-[#1B4332]">
        <img
          src={HERO_BANNER_URL}
          alt="Haras Imperial Vale Verde ao pôr do sol"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D1F17] via-[#1B4332]/65 to-[#0D1F17]/50" />

        <div className="relative z-10 flex items-center justify-between p-6 lg:p-10">
          <div className="flex items-center gap-3">
            <img
              src={HARAS_CREST_URL}
              alt="Brasão EquiGestor Haras"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-[#D4A373]/50"
            />
            <span className="font-display text-2xl font-bold tracking-tight text-white">
              EquiGestor Haras
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar tema"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 backdrop-blur-sm transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="relative z-10 p-6 lg:p-12 max-w-2xl">
          <p className="text-xs font-semibold tracking-wider uppercase text-[#D4A373]">
            Plataforma Multi-Haras · PWA Instalável
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-5xl font-bold text-white leading-[1.1] text-balance">
            Excelência na gestão do seu plantel, genética e resultados.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-neutral-200 leading-relaxed max-w-xl">
            Controle completo de genealogia, estação de monta, sanidade com alertas de AIE/Mormo, GTAs, nutrição por QR Code nas baias e centro de custos individual por animal — direto no celular ou desktop.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <PWAInstallButton variant="primary" />
            <button
              type="button"
              onClick={enterDemoMode}
              className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 backdrop-blur-sm px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4 text-[#D4A373]" />
              <span>Explorar Demonstração Imediata</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md">
          {needsEmailVerification && user ? (
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-7 shadow-sm">
              <div className="w-12 h-12 rounded-xl bg-[#D4A373]/20 text-[#9C6B3B] dark:text-[#D4A373] flex items-center justify-center">
                <Mail className="w-6 h-6" />
              </div>
              <h2 className="mt-4 text-xl font-bold">Confirme seu e-mail</h2>
              <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
                Enviamos um link de verificação para <strong>{user.email}</strong>.{' '}
                {inviteStatus === 'valid'
                  ? 'Confirme sua caixa de entrada para concluir sua entrada na equipe.'
                  : 'Confirme sua caixa de entrada para liberar a sincronização em nuvem.'}
              </p>

              {infoMsg && (
                <div className="mt-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  {infoMsg}
                </div>
              )}

              <div className="mt-6 space-y-3">
                <button
                  type="button"
                  onClick={async () => {
                    const verified = await refreshAuthUser();
                    if (!verified) {
                      setInfoMsg('Ainda aguardando confirmação. Clique no link do e-mail e tente novamente.');
                    }
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[#1B4332] text-white text-sm font-semibold hover:bg-[#143326] transition-colors"
                >
                  Já confirmei meu e-mail
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await resendVerificationEmail();
                    setInfoMsg('Novo e-mail de confirmação enviado!');
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-700 text-sm font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
                >
                  Reenviar e-mail de confirmação
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="w-full py-2 text-xs font-medium text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                >
                  Voltar e usar outra conta
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] p-6 sm:p-8 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">
                    {tab === 'login' && 'Acessar o Haras'}
                    {tab === 'register' &&
                      (inviteStatus === 'valid' ? 'Criar Conta para a Equipe' : 'Criar Conta do Haras')}
                    {tab === 'reset' && 'Recuperar Senha'}
                  </h2>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    Dados isolados em nuvem com criptografia e acesso offline.
                  </p>
                </div>
              </div>

              {/* Segmented Tabs */}
              <div className="mt-6 grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-[#0D1411]">
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    tab === 'login'
                      ? 'bg-white dark:bg-[#1B2B24] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('register');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    tab === 'register'
                      ? 'bg-white dark:bg-[#1B2B24] text-[#1B4332] dark:text-[#D4A373] shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
                  }`}
                >
                  Cadastrar-se
                </button>
              </div>

              {inviteCode && (
                <div
                  role={inviteStatus === 'invalid' || inviteStatus === 'error' ? 'alert' : 'status'}
                  className={`mt-4 rounded-xl border p-3 text-xs ${
                    inviteStatus === 'invalid' || inviteStatus === 'error'
                      ? 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
                      : 'border-[#D4A373]/40 bg-[#D4A373]/10 text-[#1B4332] dark:text-[#D4A373]'
                  }`}
                >
                  {inviteStatus === 'loading' && (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Verificando convite...
                    </span>
                  )}
                  {inviteStatus === 'valid' && (
                    <div className="space-y-2">
                      <p>
                        Convite válido para a equipe do Haras. Papel: <strong>{inviteRole}</strong>. Ao entrar ou criar a conta, ela será vinculada após a confirmação do e-mail.
                      </p>
                      <label className="block text-[11px] font-semibold">
                        Código do convite
                        <input
                          type="text"
                          readOnly
                          value={inviteCode}
                          className="mt-1 w-full min-h-[36px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D1411] px-2.5 font-mono text-[10px]"
                        />
                      </label>
                    </div>
                  )}
                  {inviteStatus === 'invalid' && (
                    <span>Este convite é inválido, expirou ou já foi utilizado. Peça um novo link ao proprietário.</span>
                  )}
                  {inviteStatus === 'error' && (
                    <span>Não foi possível verificar o convite. Verifique sua conexão e abra o link novamente.</span>
                  )}
                </div>
              )}

              {tab !== 'reset' && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="mt-5 w-full min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D1411] px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-3 hover:bg-neutral-50 dark:hover:bg-[#18241F] transition-colors disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>Continuar com Google</span>
                  </button>

                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                    <span className="text-[11px] font-medium text-neutral-400">ou use seu e-mail</span>
                    <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                  </div>
                </>
              )}

              {errorMsg && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {tab === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">Nome completo</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex: Guilherme Monteiro"
                        className="w-full min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] pl-10 pr-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B4332] dark:focus:ring-[#D4A373]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold mb-1.5">E-mail</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="gestor@seuharas.com.br"
                      className="w-full min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] pl-10 pr-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B4332] dark:focus:ring-[#D4A373]"
                    />
                  </div>
                </div>

                {tab !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold">Senha</label>
                      {tab === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setTab('reset');
                            setErrorMsg(null);
                            setInfoMsg(null);
                          }}
                          className="text-xs font-medium text-[#1B4332] dark:text-[#D4A373] hover:underline"
                        >
                          Esqueci minha senha
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0D1411] pl-10 pr-11 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B4332] dark:focus:ring-[#D4A373]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        aria-label="Mostrar senha"
                        className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-neutral-400 hover:text-neutral-700"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {tab === 'register' && password.length > 0 && (
                      <div className="mt-2">
                        <div className="grid grid-cols-4 gap-1.5">
                          {[0, 1, 2, 3].map((idx) => (
                            <div
                              key={idx}
                              className={`h-1.5 rounded-full transition-colors ${
                                idx < pwScore ? pwColors[pwScore] : 'bg-neutral-200 dark:bg-neutral-700'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                          Força da senha: <strong>{pwLabels[pwScore]}</strong> (use 8+ caracteres, maiúsculas e números)
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    busy ||
                    (Boolean(inviteCode) && inviteStatus !== 'valid' && tab !== 'login')
                  }
                  className="w-full min-h-[46px] rounded-xl bg-[#1B4332] dark:bg-[#D4A373] text-white dark:text-[#0D1411] text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-60"
                >
                  <span>
                    {tab === 'login' && 'Entrar no Sistema'}
                    {tab === 'register' && 'Criar Conta e Confirmar E-mail'}
                    {tab === 'reset' && 'Enviar Link de Redefinição'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                {tab === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('login');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="w-full py-2 text-xs font-medium text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                  >
                    Voltar para o login
                  </button>
                )}
              </form>

              <div className="mt-6 pt-5 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  Quer testar antes de cadastrar?
                </span>
                <button
                  type="button"
                  onClick={enterDemoMode}
                  className="text-xs font-semibold text-[#1B4332] dark:text-[#D4A373] hover:underline whitespace-nowrap shrink-0"
                >
                  Abrir Modo Demonstração
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
