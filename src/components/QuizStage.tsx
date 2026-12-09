import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileCheck2,
  FolderCheck,
  Lightbulb,
  Loader2,
  Mic,
  RotateCcw,
  Shield,
  Trophy,
  Volume2,
  Zap,
} from 'lucide-react';
import type {
  EssayRevisionState,
  QuizAnswer,
  ReportData,
  StudyPack,
} from '../types';

interface QuizStageProps {
  studyPack: StudyPack | null;
  currentIndex: number;
  answers: Array<QuizAnswer | null>;
  eliminatedOptions: Record<number, number[]>;
  revisionStates: Record<number, EssayRevisionState>;
  essayDrafts: Record<number, string>;
  onChangeEssayDraft: (index: number, text: string) => void;
  showSummary: boolean;
  reportData: ReportData | null;
  reportStatusText: string;
  maxCombo: number;
  isGradingEssay: boolean;
  isDictating: boolean;
  onSelectIndex: (index: number) => void;
  onSelectMcOption: (optIdx: number) => void;
  onSubmitEssay: (skipSecondChance: boolean) => void;
  onDictateEssay: () => void;
  onUseFiftyFifty: () => void;
  onSpeakQuestion: () => void;
  onFinishQuiz: () => void;
  onRestartQuiz: () => void;
  onDownloadReport: () => void;
  onSaveReportToFolder: () => void;
  onCopyReport: () => void;
}

function renderHighlightedSentence(rawText: string, wrongTokens: string[]): ReactNode {
  const wrongSet = new Set(
    wrongTokens.map((t) => String(t).toLowerCase().replace(/[.,!?;:()"']/g, '')),
  );
  return String(rawText || '')
    .split(/(\s+)/)
    .map((part, idx) => {
      if (/^\s+$/.test(part)) return part;
      const clean = part.toLowerCase().replace(/[.,!?;:()"']/g, '');
      if (clean && wrongSet.has(clean)) {
        return (
          <mark
            key={`${idx}-${part}`}
            className="bg-amber-200 text-amber-950 px-1 rounded underline decoration-rose-500 decoration-wavy"
          >
            {part}
          </mark>
        );
      }
      return <span key={`${idx}-${part}`}>{part}</span>;
    });
}

export function QuizStage({
  studyPack,
  currentIndex,
  answers,
  eliminatedOptions,
  revisionStates,
  essayDrafts,
  onChangeEssayDraft,
  showSummary,
  reportData,
  reportStatusText,
  maxCombo,
  isGradingEssay,
  isDictating,
  onSelectIndex,
  onSelectMcOption,
  onSubmitEssay,
  onDictateEssay,
  onUseFiftyFifty,
  onSpeakQuestion,
  onFinishQuiz,
  onRestartQuiz,
  onDownloadReport,
  onSaveReportToFolder,
  onCopyReport,
}: QuizStageProps) {
  const [hintVisibleForIndex, setHintVisibleForIndex] = useState<number | null>(null);

  if (!studyPack) {
    return (
      <section className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <h3 className="font-display text-xl font-semibold text-slate-900">
          Pronto para começar sua missão?
        </h3>
        <p className="text-sm text-slate-600 max-w-xl mx-auto">
          Envie uma foto do caderno, um PDF/DOCX ou cole o conteúdo da matéria acima e clique em{' '}
          <strong>Iniciar Missão (10 Questões)</strong>.
        </p>
      </section>
    );
  }

  if (showSummary && reportData) {
    const displayName =
      reportData.studentName !== 'Não informado' ? reportData.studentName : 'Campeão(ã)';

    return (
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-amber-500 text-white flex items-center justify-center mx-auto">
            <Trophy className="w-7 h-7" />
          </div>
          <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Parabéns, {displayName}! Missão concluída
          </h3>
          <p className="text-sm text-slate-600 font-medium">
            Matéria: {reportData.subject} <span aria-hidden="true">·</span> Ano: {reportData.grade}{' '}
            <span aria-hidden="true">·</span> Maior sequência: {maxCombo}x{' '}
            <span aria-hidden="true">·</span> {reportData.dateStr} às {reportData.timeStr}
          </p>
        </div>

        {/* Status do Relatório RevisaQuiz */}
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-emerald-950 flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{reportStatusText || `Arquivo ${reportData.filename} gerado`}</span>
            </span>
            <span className="text-xs font-mono-data font-semibold text-emerald-800">
              {reportData.filename}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onDownloadReport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Baixar RevisaQuiz</span>
            </button>
            <button
              type="button"
              onClick={onSaveReportToFolder}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderCheck className="w-4 h-4" />
              <span>Salvar na Pasta</span>
            </button>
            <button
              type="button"
              onClick={onCopyReport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>Copiar Texto</span>
            </button>
          </div>
        </div>

        {/* Notas */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-4">
            <span className="text-xs font-bold text-indigo-700">Nota Final</span>
            <p className="font-display text-3xl font-bold text-indigo-950 mt-1 tabular-nums">
              {reportData.finalTotal.toFixed(1).replace('.', ',')} / 10
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4">
            <span className="text-xs font-bold text-emerald-700">
              Múltipla Escolha ({reportData.mcCount})
            </span>
            <p className="font-display text-3xl font-bold text-emerald-950 mt-1 tabular-nums">
              {reportData.mcTotal.toFixed(1).replace('.', ',')} /{' '}
              {reportData.mcCount.toFixed(1).replace('.', ',')}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
            <span className="text-xs font-bold text-amber-800">
              Dissertativas ({reportData.essayCount})
            </span>
            <p className="font-display text-3xl font-bold text-amber-950 mt-1 tabular-nums">
              {reportData.essayTotal.toFixed(1).replace('.', ',')} /{' '}
              {reportData.essayCount.toFixed(1).replace('.', ',')}
            </p>
          </div>
        </div>

        {/* Pontos Fortes e Melhoria */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
            <h4 className="font-display font-semibold text-sm text-emerald-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Pontos Fortes ({reportData.strengths.length})</span>
            </h4>
            <ul className="text-xs text-slate-700 space-y-1.5 list-disc pl-4">
              {(reportData.strengths.length > 0
                ? reportData.strengths
                : ['Continue praticando para registrar acertos!']
              ).map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
            <h4 className="font-display font-semibold text-sm text-amber-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Pontos para Revisar ({reportData.improvements.length})</span>
            </h4>
            <ul className="text-xs text-slate-700 space-y-1.5 list-disc pl-4">
              {(reportData.improvements.length > 0
                ? reportData.improvements
                : ['Nenhum ponto pendente — excelente desempenho!']
              ).map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Revisão questão a questão */}
        <div className="space-y-2.5">
          <h4 className="font-display text-base font-semibold text-slate-900">
            Revisão Detalhada
          </h4>
          {reportData.details.map((d) => (
            <div
              key={d.number}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">
                  Questão {d.number} · {d.typeLabel}
                </span>
                <span
                  className={`font-semibold tabular-nums ${
                    d.score >= 0.9
                      ? 'text-emerald-700'
                      : d.score > 0
                        ? 'text-amber-700'
                        : 'text-rose-700'
                  }`}
                >
                  {d.score.toFixed(1).replace('.', ',')} pt
                </span>
              </div>
              <p className="font-semibold text-slate-800">{d.question}</p>
              <p className="text-slate-600">
                <strong>Sua resposta:</strong> {d.userAnswer}
              </p>
              <p className="text-slate-600">
                <strong>Esperado:</strong> {d.correctAnswer}
              </p>
            </div>
          ))}
        </div>

        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={onRestartQuiz}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-display font-semibold text-sm bg-indigo-600 hover:bg-indigo-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Refazer Missão com Opções Embaralhadas</span>
          </button>
        </div>
      </section>
    );
  }

  const question = studyPack.questions[currentIndex];
  if (!question) return null;

  const existingAnswer = answers[currentIndex];
  const revisionState = revisionStates[currentIndex];
  const eliminated = eliminatedOptions[currentIndex] || [];
  const showHint = hintVisibleForIndex === currentIndex;
  const allAnswered = answers.every((a) => a !== null);

  const letters = ['A', 'B', 'C', 'D'];

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-6">
      {/* Cabeçalho da questão */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex-1 min-w-[240px] space-y-1.5">
          <div className="text-xs font-semibold text-indigo-700 tabular-nums">
            Questão {currentIndex + 1} de {studyPack.questions.length} <span aria-hidden="true">·</span>{' '}
            {question.type === 'mc'
              ? 'Múltipla Escolha (1,0 pt)'
              : 'Dissertativa com Escudo Ortográfico (1,0 pt)'}
          </div>
          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 leading-snug">
            {question.question}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSpeakQuestion}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>Ouvir</span>
          </button>

          {question.type === 'mc' && !existingAnswer && eliminated.length === 0 && (
            <button
              type="button"
              onClick={onUseFiftyFifty}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Zap className="w-4 h-4" />
              <span>50/50 (2 estrelas)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setHintVisibleForIndex(showHint ? null : currentIndex)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lightbulb className="w-4 h-4" />
            <span>{showHint ? 'Ocultar Dica' : 'Pedir Dica'}</span>
          </button>
        </div>
      </div>

      {showHint && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-950 font-medium">
          <strong>Dica da Coruja Cori:</strong> {question.hint}
        </div>
      )}

      {/* Alternativas Múltipla Escolha */}
      {question.type === 'mc' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {question.options.map((optText, optIdx) => {
            const isEliminated = eliminated.includes(optIdx);
            const mcAnswer = existingAnswer && existingAnswer.type === 'mc' ? existingAnswer : null;

            let cardClasses =
              'bg-slate-50 hover:bg-indigo-50/70 border-slate-200 hover:border-indigo-300 text-slate-900';

            if (isEliminated && !mcAnswer) {
              cardClasses =
                'bg-slate-100 border-slate-200 text-slate-400 opacity-45 line-through cursor-not-allowed';
            } else if (mcAnswer) {
              if (optIdx === question.correctIndex) {
                cardClasses = 'bg-emerald-50 border-emerald-500 text-emerald-950';
              } else if (optIdx === mcAnswer.selectedIndex) {
                cardClasses = 'bg-rose-50 border-rose-400 text-rose-950';
              } else {
                cardClasses = 'bg-slate-50 border-slate-200 text-slate-400 opacity-75';
              }
            }

            return (
              <button
                key={optIdx}
                type="button"
                disabled={Boolean(mcAnswer) || isEliminated}
                onClick={() => onSelectMcOption(optIdx)}
                className={`flex items-start gap-3 p-4 rounded-xl border-2 text-left transition-colors cursor-pointer ${cardClasses}`}
              >
                <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 font-display font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 text-slate-700">
                  {letters[optIdx]}
                </span>
                <span className="text-sm font-semibold leading-snug">{optText}</span>
              </button>
            );
          })}
        </div>
      ) : (
        /* Resposta Dissertativa + Escudo Ortográfico */
        <div className="space-y-4">
          {revisionState && !existingAnswer && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display font-semibold text-sm text-amber-950 flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-amber-700" />
                  <span>Escudo Ortográfico Ativado · Segunda Chance</span>
                </span>
                <span className="text-xs font-semibold text-amber-900">
                  Corrija sem perder pontos
                </span>
              </div>
              <p className="text-xs font-semibold text-amber-900">{revisionState.message}</p>
              <div className="rounded-lg bg-white border border-amber-200 p-3 text-sm font-medium text-slate-900 leading-relaxed">
                <span className="block text-xs font-semibold text-slate-500 mb-1">
                  Sua frase analisada:
                </span>
                <div>
                  {renderHighlightedSentence(
                    essayDrafts[currentIndex] || '',
                    revisionState.wrongTokens,
                  )}
                </div>
              </div>
              <ul className="text-xs font-semibold text-rose-700 list-disc pl-5 space-y-0.5">
                {revisionState.typoIssues.map((issue, idx) => (
                  <li key={idx}>{issue}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="essayAnswerInput" className="text-xs font-bold text-slate-700">
              Escreva sua resposta completa (ou dite usando o microfone)
            </label>
            <button
              type="button"
              disabled={Boolean(existingAnswer) || isDictating}
              onClick={onDictateEssay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 border border-rose-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{isDictating ? 'Ouvindo...' : 'Falar Resposta'}</span>
            </button>
          </div>

          <textarea
            id="essayAnswerInput"
            rows={4}
            disabled={Boolean(existingAnswer)}
            value={
              existingAnswer && existingAnswer.type === 'essay'
                ? existingAnswer.userText
                : essayDrafts[currentIndex] || ''
            }
            onChange={(e) => onChangeEssayDraft(currentIndex, e.target.value)}
            placeholder="Digite sua resposta com capricho (letra maiúscula no início, acentuação e ponto final)..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 p-4 text-sm sm:text-base font-medium text-slate-900 focus:outline-none transition-colors disabled:opacity-75"
          />

          {!existingAnswer && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {revisionState && (
                <button
                  type="button"
                  disabled={isGradingEssay}
                  onClick={() => onSubmitEssay(true)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Fechar nota sem corrigir
                </button>
              )}

              <button
                type="button"
                disabled={isGradingEssay}
                onClick={() => onSubmitEssay(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-display font-semibold text-sm bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isGradingEssay ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {revisionState
                    ? 'Enviar Correção (Salvar Pontos)'
                    : 'Corrigir Resposta Dissertativa'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Feedback Imediato */}
      {existingAnswer && (
        <div
          className={`rounded-xl p-4 sm:p-5 space-y-2 border ${
            existingAnswer.score >= 0.9
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : existingAnswer.score > 0
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-rose-50 border-rose-200 text-rose-950'
          }`}
        >
          <p className="font-display font-semibold text-base tabular-nums">
            {existingAnswer.score >= 0.9
              ? `${existingAnswer.praise} (+${existingAnswer.score.toFixed(1).replace('.', ',')} pt)`
              : existingAnswer.score > 0
                ? `Quase lá! Você ganhou ${existingAnswer.score.toFixed(1).replace('.', ',')} pt`
                : 'Vamos revisar juntos! (0,0 pt)'}
          </p>
          <p className="text-sm font-medium">{question.explanation}</p>

          {question.type === 'essay' && existingAnswer.type === 'essay' && (
            <div className="space-y-1 pt-1 text-xs">
              {existingAnswer.recoveredWithShield && (
                <p className="font-bold text-emerald-800">
                  Escudo Ortográfico perfeito: você corrigiu a escrita e ganhou +1 estrela extra!
                </p>
              )}
              {existingAnswer.aiFeedback && (
                <p className="font-medium text-indigo-950">
                  <strong>Coruja Cori:</strong> {existingAnswer.aiFeedback}
                </p>
              )}
              <p>
                <strong>Resposta esperada:</strong> {question.expectedAnswer}
              </p>
              {existingAnswer.typoIssues.length > 0 && (
                <p className="font-semibold text-amber-900 tabular-nums">
                  Desconto de -{existingAnswer.penalty.toFixed(1).replace('.', ',')} pt por escrita:{' '}
                  {existingAnswer.typoIssues.join('; ')}.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Barra de Progresso e Navegação */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
        <div className="flex items-center gap-1.5 flex-wrap">
          {studyPack.questions.map((_, idx) => {
            const ans = answers[idx];
            let dotClasses = 'bg-slate-200 text-slate-700';
            if (ans) {
              if (ans.score >= 0.9) dotClasses = 'bg-emerald-600 text-white';
              else if (ans.score > 0) dotClasses = 'bg-amber-400 text-slate-900';
              else dotClasses = 'bg-rose-600 text-white';
            } else if (revisionStates[idx]) {
              dotClasses = 'bg-amber-200 text-amber-950';
            }
            const activeRing =
              idx === currentIndex ? 'ring-2 ring-indigo-600 ring-offset-1' : '';
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectIndex(idx)}
                aria-label={`Ir para questão ${idx + 1}`}
                className={`w-7 h-7 rounded-full text-xs font-bold tabular-nums transition-transform cursor-pointer ${dotClasses} ${activeRing}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => onSelectIndex(Math.max(0, currentIndex - 1))}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Anterior
          </button>

          <button
            type="button"
            onClick={() => {
              if (currentIndex < studyPack.questions.length - 1) {
                onSelectIndex(currentIndex + 1);
              } else {
                onFinishQuiz();
              }
            }}
            className="px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {currentIndex === studyPack.questions.length - 1
              ? allAnswered
                ? 'Ver Resultado e Gerar Arquivo'
                : 'Concluir Missão'
              : 'Próxima Questão'}
          </button>
        </div>
      </div>
    </section>
  );
}
