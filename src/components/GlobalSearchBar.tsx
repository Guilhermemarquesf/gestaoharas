import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, ArrowUpRight, Wallet, MapPin } from 'lucide-react';
import { useHaras } from '../context/HarasContext';

interface GlobalSearchBarProps {
  onSelectHorse: (horseId: string) => void;
  onSelectExpenseCategory: (category: string) => void;
}

interface HorseSearchHit {
  kind: 'horse';
  id: string;
  name: string;
  stallLabel: string;
  breed: string;
  status: string;
  matchedByStall: boolean;
}

interface ExpenseCategoryHit {
  kind: 'expenseCategory';
  category: string;
  count: number;
  totalAmount: number;
}

type SearchHit = HorseSearchHit | ExpenseCategoryHit;

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(val);
}

export const GlobalSearchBar: React.FC<GlobalSearchBarProps> = ({
  onSelectHorse,
  onSelectExpenseCategory,
}) => {
  const { horses, finance, nutrition } = useHaras();

  const [query, setQuery] = useState('');
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const desktopContainerRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const stallFallbackByHorseId = useMemo(() => {
    const map = new Map<string, string>();
    nutrition.forEach((n) => {
      if (n.horseId && n.stall && !map.has(n.horseId)) {
        map.set(n.horseId, n.stall);
      }
    });
    return map;
  }, [nutrition]);

  const { horseHits, expenseHits, flatHits } = useMemo(() => {
    const q = normalizeText(query);
    if (!q) {
      return {
        horseHits: [] as HorseSearchHit[],
        expenseHits: [] as ExpenseCategoryHit[],
        flatHits: [] as SearchHit[],
      };
    }

    const matchedHorses: HorseSearchHit[] = [];
    horses.forEach((h) => {
      const stallText = h.stall || stallFallbackByHorseId.get(h.id) || '';
      const normName = normalizeText(h.name);
      const normStall = normalizeText(stallText);
      const nameMatch = normName.includes(q);
      const stallMatch = normStall.includes(q);

      if (nameMatch || stallMatch) {
        matchedHorses.push({
          kind: 'horse',
          id: h.id,
          name: h.name,
          stallLabel: stallText || 'Piquete',
          breed: h.breed,
          status: h.status,
          matchedByStall: stallMatch && !nameMatch,
        });
      }
    });

    const expenseByCategory = new Map<string, { count: number; totalAmount: number }>();
    finance.forEach((tx) => {
      if (tx.txType !== 'Despesa') return;
      const cat = tx.category.trim();
      if (!cat) return;
      const prev = expenseByCategory.get(cat) || { count: 0, totalAmount: 0 };
      expenseByCategory.set(cat, {
        count: prev.count + 1,
        totalAmount: prev.totalAmount + tx.amount,
      });
    });

    const matchedExpenses: ExpenseCategoryHit[] = [];
    expenseByCategory.forEach((stats, category) => {
      if (normalizeText(category).includes(q)) {
        matchedExpenses.push({
          kind: 'expenseCategory',
          category,
          count: stats.count,
          totalAmount: stats.totalAmount,
        });
      }
    });

    matchedExpenses.sort((a, b) => b.totalAmount - a.totalAmount);

    const limitedHorses = matchedHorses.slice(0, 6);
    const limitedExpenses = matchedExpenses.slice(0, 5);

    return {
      horseHits: limitedHorses,
      expenseHits: limitedExpenses,
      flatHits: [...limitedHorses, ...limitedExpenses] as SearchHit[],
    };
  }, [query, horses, finance, stallFallbackByHorseId]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        desktopContainerRef.current &&
        !desktopContainerRef.current.contains(e.target as Node)
      ) {
        setDesktopOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 640) {
          setMobileOpen(true);
        } else {
          setDesktopOpen(true);
          desktopInputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      const id = window.setTimeout(() => mobileInputRef.current?.focus(), 40);
      return () => window.clearTimeout(id);
    }
  }, [mobileOpen]);

  const handleSelectHit = (hit: SearchHit) => {
    if (hit.kind === 'horse') {
      onSelectHorse(hit.id);
    } else {
      onSelectExpenseCategory(hit.category);
    }
    setQuery('');
    setDesktopOpen(false);
    setMobileOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setDesktopOpen(false);
      setMobileOpen(false);
      desktopInputRef.current?.blur();
      return;
    }
    if (flatHits.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatHits.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatHits.length) % flatHits.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatHits[activeIndex] || flatHits[0];
      if (target) handleSelectHit(target);
    }
  };

  const renderResultsList = () => {
    const trimmed = query.trim();

    if (!trimmed) {
      return (
        <div className="p-4 text-xs text-neutral-500 dark:text-neutral-400 space-y-2">
          <p className="font-semibold text-[#14201B] dark:text-[#F1F5F3]">
            Busca rápida do Haras
          </p>
          <p className="leading-relaxed">
            Pesquise pelo <strong className="text-[#1B4332] dark:text-[#D4A373]">nome do cavalo</strong>,{' '}
            <strong className="text-[#1B4332] dark:text-[#D4A373]">número da baia</strong> (ex.: Baia 01) ou{' '}
            <strong className="text-[#1B4332] dark:text-[#D4A373]">categoria de despesa</strong> (ex.: Veterinária, Nutrição).
          </p>
        </div>
      );
    }

    if (flatHits.length === 0) {
      return (
        <div className="p-5 text-center text-xs text-neutral-500 dark:text-neutral-400">
          Nenhum animal, baia ou categoria de despesa encontrado para &ldquo;{trimmed}&rdquo;.
        </div>
      );
    }

    let runningIdx = -1;

    return (
      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {horseHits.length > 0 && (
          <div className="py-2">
            <p className="px-3.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              Cavalos & Baias ({horseHits.length})
            </p>
            <div>
              {horseHits.map((hit) => {
                runningIdx += 1;
                const isSelected = runningIdx === activeIndex;
                return (
                  <button
                    key={hit.id}
                    type="button"
                    onClick={() => handleSelectHit(hit)}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-[#1B4332]/10 dark:bg-[#D4A373]/15'
                        : 'hover:bg-neutral-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#14201B] dark:text-[#F1F5F3] truncate">
                        {hit.name}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                        <MapPin className="w-3 h-3 shrink-0 text-[#1B4332] dark:text-[#D4A373]" />
                        <span className={hit.matchedByStall ? 'font-semibold text-[#1B4332] dark:text-[#D4A373]' : ''}>
                          {hit.stallLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{hit.breed}</span>
                        <span aria-hidden="true">·</span>
                        <span>{hit.status}</span>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-neutral-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {expenseHits.length > 0 && (
          <div className="py-2">
            <p className="px-3.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              Categorias de Despesa ({expenseHits.length})
            </p>
            <div>
              {expenseHits.map((hit) => {
                runningIdx += 1;
                const isSelected = runningIdx === activeIndex;
                return (
                  <button
                    key={hit.category}
                    type="button"
                    onClick={() => handleSelectHit(hit)}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-[#1B4332]/10 dark:bg-[#D4A373]/15'
                        : 'hover:bg-neutral-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#14201B] dark:text-[#F1F5F3] truncate">
                        {hit.category}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums mt-0.5">
                        <Wallet className="w-3 h-3 shrink-0 text-[#D4A373]" />
                        <span>
                          {hit.count} {hit.count === 1 ? 'despesa' : 'despesas'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num font-semibold text-[#14201B] dark:text-[#F1F5F3]">
                          {formatBRL(hit.totalAmount)}
                        </span>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-neutral-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop / Tablet Inline Search */}
      <div
        ref={desktopContainerRef}
        className="hidden sm:block relative flex-1 min-w-0 max-w-md"
      >
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 pointer-events-none" />
          <input
            ref={desktopInputRef}
            type="search"
            value={query}
            onFocus={() => setDesktopOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setDesktopOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Buscar cavalo, baia ou categoria de despesa..."
            aria-label="Busca global por nome de cavalo, número da baia ou categoria de despesa"
            className="w-full h-9 pl-9 pr-14 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0D1411] text-xs sm:text-sm text-[#14201B] dark:text-[#F1F5F3] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332] dark:focus:ring-[#D4A373] transition-colors"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                desktopInputRef.current?.focus();
              }}
              aria-label="Limpar busca"
              className="absolute right-2 min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="hidden lg:inline-block absolute right-3 text-[11px] font-mono-num text-neutral-400 pointer-events-none select-none">
              ⌘K
            </span>
          )}
        </div>

        {desktopOpen && (
          <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] shadow-xl max-h-[70vh] overflow-y-auto">
            {renderResultsList()}
          </div>
        )}
      </div>

      {/* Mobile Compact Search Trigger */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Abrir busca global"
        className="sm:hidden min-h-[38px] min-w-[38px] px-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0D1411] text-neutral-600 dark:text-neutral-300 inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
      >
        <Search className="w-4 h-4" />
        <span className="text-xs font-medium">Buscar</span>
      </button>

      {/* Mobile Search Overlay */}
      {mobileOpen && (
        <div
          className="sm:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex flex-col p-3"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141F1A] shadow-2xl overflow-hidden max-h-[82vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 p-2.5 border-b border-neutral-200 dark:border-neutral-800">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={mobileInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Cavalo, nº da baia ou despesa..."
                  aria-label="Busca global"
                  className="w-full min-h-[42px] pl-9 pr-8 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0D1411] text-sm text-[#14201B] dark:text-[#F1F5F3] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332] dark:focus:ring-[#D4A373]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      mobileInputRef.current?.focus();
                    }}
                    aria-label="Limpar busca"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-neutral-400"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="min-h-[42px] px-3 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
              >
                Fechar
              </button>
            </div>

            <div className="overflow-y-auto flex-1">{renderResultsList()}</div>
          </div>
        </div>
      )}
    </>
  );
};
