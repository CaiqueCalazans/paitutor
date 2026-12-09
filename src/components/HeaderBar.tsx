import { useState } from 'react';
import { Star, Volume2, VolumeX } from 'lucide-react';
import type { ActiveTab } from '../types';

interface HeaderBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  showAgentPanel: boolean;
  onToggleAgentPanel: () => void;
  stars: number;
  combo: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

export function HeaderBar({
  activeTab,
  onSelectTab,
  showAgentPanel,
  onToggleAgentPanel,
  stars,
  combo,
  soundEnabled,
  onToggleSound,
}: HeaderBarProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#top"
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-600 rounded-lg"
        >
          {!logoFailed ? (
            <img
              src="/assets/aistudio/Gemini_Generated_Image_p2xfixp2xfixp2xf_35e815c2.png"
              alt="Logo PaiTutor"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <span
              className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shrink-0"
              aria-hidden="true"
            >
              <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M8.5 25.5C13.2 23.6 18.8 23.8 23.3 26.3V39.5C18.8 37.1 13.2 36.9 8.5 38.8V25.5Z" fill="#FFFFFF" />
                <path d="M39.5 25.5C34.8 23.6 29.2 23.8 24.7 26.3V39.5C29.2 37.1 34.8 36.9 39.5 38.8V25.5Z" fill="#FFFFFF" />
              </svg>
            </span>
          )}
          <span className="font-display text-xl font-bold tracking-tight text-slate-900">
            PaiTutor
          </span>
        </a>

        {/* Zone 2: Primary Navigation */}
        <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-6">
          <button
            type="button"
            onClick={() => onSelectTab('quiz')}
            className={`text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
              activeTab === 'quiz'
                ? 'text-indigo-600 border-indigo-600'
                : 'text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            Missão Quiz
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('flashcards')}
            className={`text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
              activeTab === 'flashcards'
                ? 'text-indigo-600 border-indigo-600'
                : 'text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            Flashcards 3D
          </button>
          <button
            type="button"
            onClick={onToggleAgentPanel}
            className={`text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
              showAgentPanel
                ? 'text-indigo-600 border-indigo-600'
                : 'text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            Agente e Exportação
          </button>
        </nav>

        {/* Zone 3: Session Counters & Sound Control */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-slate-600 tabular-nums whitespace-nowrap shrink-0">
            <span className="inline-flex items-center gap-1 text-amber-700">
              <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
              <span>{stars} estrelas</span>
            </span>
            {combo > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="text-orange-700">Combo {combo}x</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Silenciar efeitos sonoros' : 'Ativar efeitos sonoros'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-indigo-600" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? 'Som ligado' : 'Som mudo'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleAgentPanel}
            className="md:hidden inline-flex items-center px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Agente
          </button>
        </div>
      </div>
    </header>
  );
}
