import { Award, BookOpenCheck, HelpCircle, Layers, Loader2, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import type { StudyPack } from '../types';

interface FlashcardsStageProps {
  studyPack: StudyPack | null;
  subject: string;
  currentCardIndex: number;
  isFlipped: boolean;
  masteredCards: number[];
  isRegenerating: boolean;
  onSelectCard: (index: number) => void;
  onFlip: () => void;
  onPrevCard: () => void;
  onNextCard: () => void;
  onMasterCard: () => void;
  onSpeakCard: () => void;
  onResetMastered: () => void;
  onGenerateMoreFlashcards: () => void;
  onGenerateNewQuizSameSubject: () => void;
  onStudyAnotherSubject: () => void;
}

export function FlashcardsStage({
  studyPack,
  subject,
  currentCardIndex,
  isFlipped,
  masteredCards,
  isRegenerating,
  onSelectCard,
  onFlip,
  onPrevCard,
  onNextCard,
  onMasterCard,
  onSpeakCard,
  onResetMastered,
  onGenerateMoreFlashcards,
  onGenerateNewQuizSameSubject,
  onStudyAnotherSubject,
}: FlashcardsStageProps) {
  const cards = studyPack?.flashcards || [];

  if (cards.length === 0) {
    return (
      <section className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <h3 className="font-display text-xl font-semibold text-slate-900">
          Flashcards 3D de Revisão
        </h3>
        <p className="text-sm text-slate-600 max-w-xl mx-auto">
          Gere uma missão acima para desbloquear os 10 cartões interativos de revisão rápida!
        </p>
      </section>
    );
  }

  const allMastered = masteredCards.length >= cards.length;
  const safeIdx = currentCardIndex % cards.length;
  const card = cards[safeIdx];
  const isMastered = masteredCards.includes(safeIdx);
  const subjectLabel = subject.trim() || 'esta matéria';

  if (allMastered) {
    return (
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto">
          <BookOpenCheck className="w-7 h-7" />
        </div>

        <div className="space-y-2 max-w-xl mx-auto">
          <p className="text-xs font-semibold text-emerald-700 tabular-nums">
            {masteredCards.length} de {cards.length} flashcards memorizados
          </p>
          <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Parabéns! Você memorizou todos os {cards.length} flashcards!
          </h3>
          <p className="text-sm text-slate-600">
            Escolha como quer continuar seus estudos agora em <strong>{subjectLabel}</strong>:
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto pt-2">
          <button
            type="button"
            disabled={isRegenerating}
            onClick={onGenerateMoreFlashcards}
            className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white transition-colors cursor-pointer"
          >
            {isRegenerating ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Layers className="w-5 h-5" />
            )}
            <span className="font-display font-semibold text-sm">Gerar Novos Flashcards</span>
            <span className="text-xs text-indigo-100">+10 cartões inéditos</span>
          </button>

          <button
            type="button"
            disabled={isRegenerating}
            onClick={onGenerateNewQuizSameSubject}
            className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white transition-colors cursor-pointer"
          >
            {isRegenerating ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <HelpCircle className="w-5 h-5" />
            )}
            <span className="font-display font-semibold text-sm">Gerar Outro Quiz</span>
            <span className="text-xs text-emerald-100">Mesma matéria · 10 questões</span>
          </button>

          <button
            type="button"
            disabled={isRegenerating}
            onClick={onStudyAnotherSubject}
            className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-900 border border-slate-200 transition-colors cursor-pointer"
          >
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <span className="font-display font-semibold text-sm">Estudar Outra Matéria</span>
            <span className="text-xs text-slate-600">Enviar novo material</span>
          </button>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={onResetMastered}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-700 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rever estes {cards.length} flashcards novamente</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold text-indigo-700 tabular-nums">
            Cartão {safeIdx + 1} de {cards.length} <span aria-hidden="true">·</span> Memorizados:{' '}
            {masteredCards.length} de {cards.length}
          </span>
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Toque no cartão para virar e conferir a resposta
          </h3>
        </div>

        <button
          type="button"
          onClick={onSpeakCard}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
          <span>Ouvir Cartão</span>
        </button>
      </div>

      {/* Indicador visual dos 10 cartões */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {cards.map((_, idx) => {
          const done = masteredCards.includes(idx);
          const active = idx === safeIdx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectCard(idx)}
              aria-label={`Ir para cartão ${idx + 1}`}
              className={`w-7 h-7 rounded-full text-xs font-bold tabular-nums transition-transform cursor-pointer ${
                done
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              } ${active ? 'ring-2 ring-indigo-600 ring-offset-1' : ''}`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <div className="card-perspective">
        <div
          role="button"
          tabIndex={0}
          aria-label="Virar cartão de estudo"
          onClick={onFlip}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onFlip();
            }
          }}
          className={`card-inner ${isFlipped ? 'flipped' : ''}`}
        >
          <div className="card-face bg-indigo-600 text-white p-6 sm:p-8 flex flex-col justify-between">
            <span className="text-xs font-semibold text-indigo-200">Pergunta / Conceito</span>
            <p className="font-display text-xl sm:text-2xl font-bold text-center leading-snug my-4">
              {card.front}
            </p>
            <span className="text-xs font-medium text-indigo-200 text-center">
              Clique para ver a resposta
            </span>
          </div>

          <div className="card-face card-back bg-amber-50 border-2 border-amber-300 text-slate-900 p-6 sm:p-8 flex flex-col justify-between">
            <span className="text-xs font-semibold text-amber-800">Resposta Explicada</span>
            <div className="space-y-3 text-center my-3">
              <p className="font-display text-lg sm:text-xl font-bold text-slate-900">
                {card.back}
              </p>
              <p className="text-xs sm:text-sm font-medium text-amber-900 bg-amber-100 rounded-xl p-3">
                {card.tip}
              </p>
            </div>
            <span className="text-xs font-medium text-amber-800 text-center">
              Clique para voltar à pergunta
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onPrevCard}
          className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Cartão Anterior
        </button>

        <button
          type="button"
          disabled={isMastered}
          onClick={onMasterCard}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isMastered
              ? 'bg-emerald-600 text-white cursor-default'
              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>{isMastered ? 'Cartão memorizado' : 'Já aprendi este! (+1 estrela)'}</span>
        </button>

        <button
          type="button"
          onClick={onNextCard}
          className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Próximo Cartão
        </button>
      </div>
    </section>
  );
}
