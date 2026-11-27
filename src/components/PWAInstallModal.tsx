import React, { useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'compact' | 'sidebar';
  onInstalledToast?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'primary',
  onInstalledToast,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok && onInstalledToast) {
        onInstalledToast();
      }
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'sidebar'
      ? 'w-full flex items-center justify-center gap-2 rounded-xl border border-[#D4A373]/40 bg-[#D4A373]/15 px-3 py-2.5 text-xs font-semibold text-[#F8F9FA] hover:bg-[#D4A373]/25 transition-colors whitespace-nowrap shrink-0 min-h-[44px]'
      : variant === 'compact'
        ? 'inline-flex items-center gap-1.5 rounded-lg border border-[#1B4332]/25 dark:border-[#D4A373]/30 bg-white dark:bg-[#16221D] px-3 py-2 text-xs font-semibold text-[#1B4332] dark:text-[#D4A373] hover:bg-[#1B4332]/5 dark:hover:bg-[#D4A373]/10 transition-colors whitespace-nowrap shrink-0 min-h-[40px]'
        : 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] dark:bg-[#D4A373] px-4 py-2.5 text-sm font-semibold text-white dark:text-[#0D1411] hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 min-h-[44px]';

  return (
    <>
      <button type="button" onClick={handleTrigger} className={buttonClass}>
        <Download className="w-4 h-4 shrink-0" />
        <span>Baixar App no Celular</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#141F1A] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl text-[#14201B] dark:text-[#F1F5F3]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#1B4332] flex items-center justify-center text-[#D4A373] shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold leading-tight">
                    Instalar EquiGestor Haras
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Acesso rápido na tela inicial e cache offline no campo
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await install();
                    if (ok) setShowGuide(false);
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-[#1B4332] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#143326] transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Instalar Agora neste Dispositivo
                </button>
              )}

              <div className={`rounded-xl border p-4 ${isIOS ? 'border-[#D4A373] bg-[#D4A373]/10' : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0D1411]'}`}>
                <p className="text-xs font-bold text-[#1B4332] dark:text-[#D4A373]">
                  iPhone / iPad (Safari)
                </p>
                <ol className="mt-2 space-y-2 text-xs text-neutral-700 dark:text-neutral-300">
                  <li className="flex items-center gap-2">
                    <Share className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373] shrink-0" />
                    <span>1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <PlusSquare className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373] shrink-0" />
                    <span>2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#1B4332] dark:text-[#D4A373] shrink-0" />
                    <span>3. Confirme em <strong>Adicionar</strong> no canto superior direito.</span>
                  </li>
                </ol>
              </div>

              <div className={`rounded-xl border p-4 ${!isIOS ? 'border-[#1B4332]/40 bg-[#1B4332]/5 dark:bg-[#1B4332]/20' : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0D1411]'}`}>
                <p className="text-xs font-bold text-[#1B4332] dark:text-[#D4A373]">
                  Android (Chrome / Edge)
                </p>
                <ol className="mt-2 space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300">
                  <li>1. Toque no menu <strong>⋮</strong> (três pontos) no canto superior direito.</li>
                  <li>2. Selecione <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
                  <li>3. Confirme para abrir em tela cheia como app nativo.</li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-neutral-100 dark:bg-neutral-800 text-sm font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};
