import { useEffect, useRef, useState } from 'react';
import { HelpCircle, Layers } from 'lucide-react';
import {
  buildMascotState,
  captureVoiceDictation,
  createTraceEntry,
  DEFAULT_GEM_PROMPT,
  runEssayGraderSkill,
  runIngestionSkill,
  runQuizGeneratorSkill,
  speakText,
} from './agent/skills';
import {
  clearStoredGeminiApiKey,
  getStoredGeminiApiKey,
  setStoredGeminiApiKey,
} from './agent/geminiDirect';
import {
  clearStoredAccessCode,
  getStoredAccessCode,
  isBackendConfigured,
  setStoredAccessCode,
} from './agent/backendConfig';
import { AgentConfigPanel } from './components/AgentConfigPanel';
import { FlashcardsStage } from './components/FlashcardsStage';
import { HeaderBar } from './components/HeaderBar';
import { MascotBanner } from './components/MascotBanner';
import { QuizStage } from './components/QuizStage';
import { StudySetupCard } from './components/StudySetupCard';
import type {
  ActiveTab,
  AgentTraceEntry,
  AttachmentItem,
  DetectedMetadata,
  EssayRevisionState,
  GeminiModelId,
  MascotEvent,
  QuizAnswer,
  ReportData,
  ReportFormat,
  StatusFeedback,
  StudentProfile,
  StudyPack,
} from './types';
import { launchConfetti, playSoundEffect } from './utils/audioAndConfetti';
import { detectMetadataLocallyFromHints } from './utils/fileParsers';
import {
  generateBalancedCorrectSlots,
  placeOptionAtBalancedSlot,
} from './utils/localFallbacks';
import {
  buildReportData,
  formatReportContent,
  getMimeForExtension,
  getRevisaQuizFilename,
  saveReportToLinkedDirectory,
  triggerBrowserFileDownload,
} from './utils/reportExporter';

const STORAGE_KEYS = {
  geminiModel: 'paitutor_gemini_model',
  gemPrompt: 'paitutor_gem_prompt',
  stars: 'paitutor_stars',
  soundEnabled: 'paitutor_sound_enabled',
  reportFormat: 'paitutor_report_format',
  autoGenerateFile: 'paitutor_auto_generate_file',
  voiceRate: 'paitutor_voice_rate',
  mcCount: 'paitutor_mc_count',
};

export default function App() {
  const confettiCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [directKeySaved, setDirectKeySaved] = useState<boolean>(
    () => getStoredGeminiApiKey().length > 0,
  );
  const [accessCodeSaved, setAccessCodeSaved] = useState<boolean>(
    () => getStoredAccessCode().length > 0,
  );
  const [geminiModel, setGeminiModel] = useState<GeminiModelId>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.geminiModel);
    return saved === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
  });
  const [systemPrompt, setSystemPrompt] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.gemPrompt) || DEFAULT_GEM_PROMPT,
  );
  const [reportFormat, setReportFormat] = useState<ReportFormat>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.reportFormat);
    return saved === 'txt' || saved === 'md' || saved === 'doc' || saved === 'html'
      ? saved
      : 'auto';
  });
  const [autoGenerateFile, setAutoGenerateFile] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.autoGenerateFile);
    return saved === null ? true : saved === 'true';
  });

  const [stars, setStars] = useState<number>(() => {
    const val = Number(localStorage.getItem(STORAGE_KEYS.stars) || '0');
    return Number.isFinite(val) ? val : 0;
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.soundEnabled);
    return saved === null ? true : saved === 'true';
  });
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);

  const [activeTab, setActiveTab] = useState<ActiveTab>('quiz');
  const [showAgentPanel, setShowAgentPanel] = useState(false);

  const [student, setStudent] = useState<StudentProfile>({
    name: '',
    grade: '',
    subject: '',
  });
  const [autoDetectedFields, setAutoDetectedFields] = useState({
    name: false,
    grade: false,
    subject: false,
  });

  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [studyText, setStudyText] = useState('');
  const [directoryHandle, setDirectoryHandle] = useState<FileSystemDirectoryHandle | null>(null);

  const [studyPack, setStudyPack] = useState<StudyPack | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Array<QuizAnswer | null>>([]);
  const [eliminatedOptions, setEliminatedOptions] = useState<Record<number, number[]>>({});
  const [essayAttempts, setEssayAttempts] = useState<Record<number, number>>({});
  const [revisionStates, setRevisionStates] = useState<Record<number, EssayRevisionState>>({});
  const [essayDrafts, setEssayDrafts] = useState<Record<number, string>>({});

  const [showSummary, setShowSummary] = useState(false);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [reportStatusText, setReportStatusText] = useState('');

  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [masteredCards, setMasteredCards] = useState<number[]>([]);

  const [autoRead, setAutoRead] = useState(false);
  const [voiceRate, setVoiceRate] = useState<number>(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEYS.voiceRate));
    return saved === 1 || saved === 2 || saved === 3 ? saved : 2;
  });
  const [mcCount, setMcCount] = useState<number>(() => {
    const raw = localStorage.getItem(STORAGE_KEYS.mcCount);
    if (raw === null) return 7;
    const saved = Number(raw);
    return Number.isInteger(saved) && saved >= 0 && saved <= 10 ? saved : 7;
  });
  const [mascotEvent, setMascotEvent] = useState<MascotEvent>('idle');

  const [isGenerating, setIsGenerating] = useState(false);
  const [isGradingEssay, setIsGradingEssay] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [status, setStatus] = useState<StatusFeedback>(() => ({
    message:
      getStoredGeminiApiKey().length === 0 &&
      !isBackendConfigured() &&
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('github.io')
        ? 'Para os anexos funcionarem neste endereço, abra o Painel do Agente e salve sua chave Gemini (modo direto, só neste aparelho). Depois anexe o material e inicie a missão!'
        : 'Anexe fotos, documentos ou cole o conteúdo acima para iniciar a missão!',
    tone: 'neutral',
  }));
  const [trace, setTrace] = useState<AgentTraceEntry[]>([]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        setGeminiConfigured(Boolean(data?.geminiConfigured));
      })
      .catch(() => {
        setGeminiConfigured(false);
      });

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  const pushTrace = (
    skillId: string,
    action: string,
    durationMs: number,
    statusVal: 'ok' | 'error' = 'ok',
    error?: string,
  ) => {
    setTrace((prev) => [createTraceEntry(skillId, action, durationMs, statusVal, error), ...prev]);
  };

  const applyDetectedMetadata = (meta: DetectedMetadata) => {
    setStudent((prev) => {
      const next = { ...prev };
      const flags = { name: false, grade: false, subject: false };
      if (meta.studentName && !prev.name.trim()) {
        next.name = meta.studentName;
        flags.name = true;
      }
      if (meta.grade && !prev.grade.trim()) {
        next.grade = meta.grade;
        flags.grade = true;
      }
      if (meta.subject && !prev.subject.trim()) {
        next.subject = meta.subject;
        flags.subject = true;
      }
      if (flags.name || flags.grade || flags.subject) {
        setAutoDetectedFields((old) => ({
          name: old.name || flags.name,
          grade: old.grade || flags.grade,
          subject: old.subject || flags.subject,
        }));
      }
      return next;
    });
  };

  const updateStars = (delta: number) => {
    setStars((prev) => {
      const next = Math.max(0, prev + delta);
      localStorage.setItem(STORAGE_KEYS.stars, String(next));
      return next;
    });
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    localStorage.setItem(STORAGE_KEYS.soundEnabled, String(next));
    if (next) playSoundEffect('correct', 1);
    pushTrace('gamification', 'toggleSound', 2);
  };

  const handleFilesAdded = async (files: File[]) => {
    const t0 = performance.now();
    setStatus({ message: `Lendo ${files.length} arquivo(s)...`, tone: 'loading' });
    try {
      const res = await runIngestionSkill(files, studyText);
      const merged = [...attachments, ...res.newAttachments];
      setAttachments(merged);

      const textBlocks = merged
        .filter((a) => a.extractedText.trim())
        .map((a) => `[Arquivo: ${a.name}]\n${a.extractedText.trim()}`);
      if (textBlocks.length > 0) {
        setStudyText(textBlocks.join('\n\n'));
      }

      applyDetectedMetadata(res.detectedMetadata);
      pushTrace('ingestion', 'readFiles', performance.now() - t0);

      if (res.warnings.length > 0) {
        setStatus({
          message: res.warnings[0],
          tone: 'error',
        });
      } else {
        setStatus({
          message: `${merged.length} arquivo(s) pronto(s) para leitura pela IA e criação da missão!`,
          tone: 'success',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao ler arquivos.';
      pushTrace('ingestion', 'readFiles', performance.now() - t0, 'error', msg);
      setStatus({ message: 'Não foi possível ler um dos arquivos selecionados.', tone: 'error' });
    }
  };

  const handleRemoveAttachment = (id: string) => {
    const next = attachments.filter((a) => a.id !== id);
    setAttachments(next);
    const textBlocks = next
      .filter((a) => a.extractedText.trim())
      .map((a) => `[Arquivo: ${a.name}]\n${a.extractedText.trim()}`);
    if (textBlocks.length > 0) {
      setStudyText(textBlocks.join('\n\n'));
    }
  };

  const handlePickFolder = async () => {
    const picker = (window as unknown as {
      showDirectoryPicker?: (opts?: { mode: string }) => Promise<FileSystemDirectoryHandle>;
    }).showDirectoryPicker;
    if (typeof picker !== 'function') {
      setStatus({
        message: 'Este navegador salva os relatórios na pasta Downloads padrão.',
        tone: 'neutral',
      });
      return;
    }
    try {
      const handle = await picker({ mode: 'readwrite' });
      if (handle) {
        setDirectoryHandle(handle);
        setStatus({
          message: `Pasta "${handle.name}" vinculada para salvar o RevisaQuiz!`,
          tone: 'success',
        });
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name !== 'AbortError') {
        setStatus({ message: 'Não foi possível acessar a pasta selecionada.', tone: 'error' });
      }
    }
  };

  const handleGenerateStudyPack = async () => {
    if (!studyText.trim() && attachments.length === 0) {
      setStatus({
        message: 'Anexe uma foto/documento ou cole o conteúdo antes de iniciar!',
        tone: 'error',
      });
      return;
    }

    const t0 = performance.now();
    setIsGenerating(true);
    setStatus({
      message:
        geminiConfigured === false && !isBackendConfigured() && !getStoredGeminiApiKey()
          ? 'Preparando missão no modo local...'
          : 'A Coruja Cori está criando 10 questões e 10 flashcards...',
      tone: 'loading',
    });

    try {
      const res = await runQuizGeneratorSkill({
        text: studyText.trim(),
        attachments,
        student,
        systemInstruction: systemPrompt,
        model: geminiModel,
        mcCount,
      });

      if (!res.pack) {
        pushTrace('quizGenerator', 'generate(error)', performance.now() - t0, 'error', res.fallbackReason);
        setStatus({
          message: res.fallbackReason || 'Não foi possível gerar a missão com o material enviado.',
          tone: 'error',
        });
        return;
      }

      if (res.pack.detectedMetadata) {
        applyDetectedMetadata(res.pack.detectedMetadata);
      }

      setStudyPack(res.pack);
      setCurrentQuestionIndex(0);
      setAnswers(new Array(res.pack.questions.length).fill(null));
      setEliminatedOptions({});
      setEssayAttempts({});
      setRevisionStates({});
      setEssayDrafts({});
      setCurrentCardIndex(0);
      setIsCardFlipped(false);
      setMasteredCards([]);
      setShowSummary(false);
      setReportData(null);
      setCombo(0);
      setMaxCombo(0);
      setMascotEvent('thinking');
      setActiveTab('quiz');

      pushTrace('quizGenerator', `generate(${res.source})`, performance.now() - t0);

      if (res.source === 'gemini') {
        setStatus({
          message: res.notice
            ? `Missão criada com sucesso pela IA! ${res.notice}`
            : 'Missão criada com sucesso pela IA!',
          tone: res.notice ? 'neutral' : 'success',
        });
      } else {
        setStatus({
          message: res.fallbackReason
            ? `Modo local ativo (${res.fallbackReason}). Missão pronta!`
            : 'Missão pronta no modo local!',
          tone: 'neutral',
        });
      }

      if (autoRead && res.pack.questions[0]) {
        const firstQ = res.pack.questions[0];
        const txt =
          firstQ.type === 'mc'
            ? `Questão 1. ${firstQ.question}. Alternativas: ${firstQ.options.map((o, i) => `${['A', 'B', 'C', 'D'][i]}: ${o}`).join('. ')}`
            : `Questão dissertativa 1. ${firstQ.question}`;
        speakText(txt, voiceRate);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const recordAnswerGamification = (
    isCorrect: boolean,
    score: number,
    recoveredWithShield = false,
  ) => {
    const t0 = performance.now();
    if (isCorrect || score >= 0.7) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((prev) => Math.max(prev, nextCombo));

      let earned = score >= 0.9 ? 1 : 0;
      if (recoveredWithShield) earned += 1;
      const comboBonus = nextCombo > 0 && nextCombo % 3 === 0;
      if (comboBonus) earned += 1;

      if (earned > 0) updateStars(earned);
      setMascotEvent(comboBonus ? 'combo' : 'correct');
      if (soundEnabled) playSoundEffect('correct', nextCombo);
      launchConfetti(confettiCanvasRef.current, comboBonus ? 'grand' : 'normal');
    } else {
      setCombo(0);
      setMascotEvent('wrong');
      if (soundEnabled) playSoundEffect(score > 0 ? 'partial' : 'wrong', 1);
    }
    pushTrace('gamification', 'recordAnswer', performance.now() - t0);
  };

  const handleSelectMcOption = (optIdx: number) => {
    if (!studyPack || answers[currentQuestionIndex]) return;
    const q = studyPack.questions[currentQuestionIndex];
    if (q.type !== 'mc') return;

    const isCorrect = optIdx === q.correctIndex;
    const nextAnswers = [...answers];
    nextAnswers[currentQuestionIndex] = {
      type: 'mc',
      selectedIndex: optIdx,
      isCorrect,
      score: isCorrect ? 1.0 : 0.0,
      praise: isCorrect ? 'Mandou super bem!' : 'Vamos revisar juntos!',
      answeredAt: new Date().toISOString(),
    };
    setAnswers(nextAnswers);
    recordAnswerGamification(isCorrect, isCorrect ? 1.0 : 0.0);
  };

  const handleUseFiftyFifty = () => {
    if (!studyPack) return;
    const q = studyPack.questions[currentQuestionIndex];
    if (q.type !== 'mc' || answers[currentQuestionIndex]) return;
    if ((eliminatedOptions[currentQuestionIndex] || []).length > 0) return;

    if (stars < 2) {
      setStatus({
        message: 'Você precisa de 2 estrelas para ativar o poder 50/50.',
        tone: 'error',
      });
      return;
    }

    const wrongIndices = q.options.map((_, i) => i).filter((i) => i !== q.correctIndex);
    for (let i = wrongIndices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [wrongIndices[i], wrongIndices[j]] = [wrongIndices[j], wrongIndices[i]];
    }

    updateStars(-2);
    setEliminatedOptions((prev) => ({
      ...prev,
      [currentQuestionIndex]: wrongIndices.slice(0, 2),
    }));
    setMascotEvent('powerup');
    if (soundEnabled) playSoundEffect('powerup', 1);
    pushTrace('gamification', 'powerUp5050', 3);
    setStatus({
      message: 'Poder 50/50 ativado! 2 alternativas erradas eliminadas.',
      tone: 'success',
    });
  };

  const handleSubmitEssay = async (skipSecondChance: boolean) => {
    if (!studyPack || answers[currentQuestionIndex]) return;
    const q = studyPack.questions[currentQuestionIndex];
    if (q.type !== 'essay') return;

    const draft = (essayDrafts[currentQuestionIndex] || '').trim();
    if (!draft) {
      setStatus({
        message: 'Escreva ou dite sua resposta dissertativa antes de corrigir!',
        tone: 'error',
      });
      return;
    }

    const t0 = performance.now();
    const attempt = (essayAttempts[currentQuestionIndex] || 0) + 1;
    setEssayAttempts((prev) => ({ ...prev, [currentQuestionIndex]: attempt }));
    setIsGradingEssay(true);
    setStatus({ message: 'Escudo Ortográfico analisando sua resposta...', tone: 'loading' });

    try {
      const result = await runEssayGraderSkill({
        questionObj: q,
        userAnswer: draft,
        student,
        systemInstruction: systemPrompt,
        model: geminiModel,
        attempt,
        skipSecondChance,
      });

      if (result.status === 'needs_revision') {
        setRevisionStates((prev) => ({ ...prev, [currentQuestionIndex]: result }));
        setMascotEvent('secondChance');
        setStatus({
          message: 'Escudo Ortográfico ativado! Corrija os destaques em amarelo e envie novamente.',
          tone: 'neutral',
        });
        if (autoRead) speakText(result.message, voiceRate);
        pushTrace('essayGrader', 'secondChance', performance.now() - t0);
      } else {
        setRevisionStates((prev) => {
          const copy = { ...prev };
          delete copy[currentQuestionIndex];
          return copy;
        });
        const nextAnswers = [...answers];
        nextAnswers[currentQuestionIndex] = result;
        setAnswers(nextAnswers);
        recordAnswerGamification(result.isCorrect, result.score, result.recoveredWithShield);
        setStatus({ message: 'Resposta dissertativa corrigida!', tone: 'success' });
        pushTrace('essayGrader', `grade(${result.source})`, performance.now() - t0);
      }
    } finally {
      setIsGradingEssay(false);
    }
  };

  const handleDictateEssay = async () => {
    const t0 = performance.now();
    setIsDictating(true);
    const res = await captureVoiceDictation();
    setIsDictating(false);

    if (!res.supported) {
      pushTrace('voiceNarrator', 'dictate', performance.now() - t0, 'error', res.message);
      setStatus({
        message: res.message || 'Ditado não suportado neste navegador.',
        tone: 'error',
      });
      return;
    }
    if (res.transcript) {
      setEssayDrafts((prev) => {
        const cur = (prev[currentQuestionIndex] || '').trim();
        return {
          ...prev,
          [currentQuestionIndex]: cur ? `${cur} ${res.transcript}` : res.transcript,
        };
      });
      pushTrace('voiceNarrator', 'dictate', performance.now() - t0);
      setStatus({
        message: 'Fala transcrita! Confira a maiúscula e o ponto final.',
        tone: 'success',
      });
    } else {
      setStatus({
        message: 'Não consegui captar a fala. Tente falar mais perto do microfone.',
        tone: 'neutral',
      });
    }
  };

  const handleSpeakCurrentQuestion = () => {
    if (!studyPack) return;
    const q = studyPack.questions[currentQuestionIndex];
    const txt =
      q.type === 'mc'
        ? `Questão ${q.id}. ${q.question}. Alternativas: ${q.options.map((o, i) => `${['A', 'B', 'C', 'D'][i]}: ${o}`).join('. ')}`
        : `Questão dissertativa ${q.id}. ${q.question}`;
    const ok = speakText(txt, voiceRate);
    pushTrace('voiceNarrator', 'speakQuestion', 5, ok ? 'ok' : 'error');
  };

  const handleSelectQuestionIndex = (idx: number) => {
    setCurrentQuestionIndex(idx);
    if (autoRead && studyPack && !answers[idx] && !revisionStates[idx]) {
      const q = studyPack.questions[idx];
      const txt =
        q.type === 'mc'
          ? `Questão ${q.id}. ${q.question}. Alternativas: ${q.options.map((o, i) => `${['A', 'B', 'C', 'D'][i]}: ${o}`).join('. ')}`
          : `Questão dissertativa ${q.id}. ${q.question}`;
      speakText(txt, voiceRate);
    }
  };

  const exportReport = async (options: { forceDownloadOnly?: boolean; copyOnly?: boolean } = {}) => {
    const t0 = performance.now();
    const built = buildReportData({
      student,
      studyPack,
      answers,
      attachments,
      preferredFormat: reportFormat,
    });
    setReportData(built);
    const content = formatReportContent(built);
    const mime = getMimeForExtension(built.ext);

    if (options.copyOnly) {
      try {
        const plain = formatReportContent({ ...built, ext: 'txt' });
        await navigator.clipboard.writeText(plain);
        pushTrace('reportExporter', 'copy', performance.now() - t0);
        setStatus({ message: 'Relatório copiado para a área de transferência!', tone: 'success' });
      } catch {
        setStatus({ message: 'Não foi possível copiar automaticamente.', tone: 'error' });
      }
      return;
    }

    if (!options.forceDownloadOnly && directoryHandle) {
      const saved = await saveReportToLinkedDirectory(directoryHandle, built.filename, content);
      if (saved) {
        const msg = `Arquivo ${built.filename} salvo na pasta "${directoryHandle.name}"!`;
        setReportStatusText(msg);
        setStatus({ message: msg, tone: 'success' });
        pushTrace('reportExporter', 'saveFolder', performance.now() - t0);
        return;
      }
    }

    triggerBrowserFileDownload(built.filename, content, mime);
    const msg = `Arquivo ${built.filename} gerado e baixado!`;
    setReportStatusText(msg);
    setStatus({ message: msg, tone: 'success' });
    pushTrace('reportExporter', 'download', performance.now() - t0);
  };

  const handleFinishQuiz = async () => {
    if (!studyPack) return;
    if (soundEnabled) playSoundEffect('finish', 1);
    launchConfetti(confettiCanvasRef.current, 'grand');
    setMascotEvent('finish');

    const built = buildReportData({
      student,
      studyPack,
      answers,
      attachments,
      preferredFormat: reportFormat,
    });
    setReportData(built);
    setShowSummary(true);

    if (autoGenerateFile) {
      await exportReport();
    } else {
      setReportStatusText(`Relatório ${built.filename} pronto para download.`);
    }
  };

  const handleRestartQuiz = () => {
    if (!studyPack) return;
    const mcCount = studyPack.questions.filter((q) => q.type === 'mc').length;
    const targetSlots = generateBalancedCorrectSlots(mcCount);
    let mcIdx = 0;
    const reshuffled: StudyPack = {
      ...studyPack,
      questions: studyPack.questions.map((q) => {
        if (q.type === 'mc') {
          const sh = placeOptionAtBalancedSlot(q.options, q.correctIndex, targetSlots[mcIdx++] ?? 0);
          return { ...q, options: sh.options, correctIndex: sh.correctIndex };
        }
        return q;
      }),
    };
    setStudyPack(reshuffled);
    setCurrentQuestionIndex(0);
    setAnswers(new Array(reshuffled.questions.length).fill(null));
    setEliminatedOptions({});
    setEssayAttempts({});
    setRevisionStates({});
    setEssayDrafts({});
    setCombo(0);
    setMaxCombo(0);
    setShowSummary(false);
    setMascotEvent('thinking');
  };

  const handleGenerateMoreFlashcards = async () => {
    if (!studyPack) return;
    const t0 = performance.now();
    setIsGenerating(true);
    setStatus({
      message: 'A Coruja Cori está criando 10 novos flashcards sobre a mesma matéria...',
      tone: 'loading',
    });

    try {
      const avoidTopics = studyPack.flashcards.map((c) => c.front);
      const res = await runQuizGeneratorSkill({
        text: studyText.trim(),
        attachments,
        student,
        systemInstruction: systemPrompt,
        model: geminiModel,
        mode: 'flashcards_only',
        avoidTopics,
      });

      if (!res.pack) {
        pushTrace('quizGenerator', 'newFlashcards(error)', performance.now() - t0, 'error', res.fallbackReason);
        setStatus({
          message: res.fallbackReason || 'Não foi possível gerar novos flashcards.',
          tone: 'error',
        });
        return;
      }

      const nextCards = res.pack.flashcards || [];
      if (nextCards.length > 0) {
        setStudyPack((prev) => (prev ? { ...prev, flashcards: nextCards } : prev));
        setCurrentCardIndex(0);
        setIsCardFlipped(false);
        setMasteredCards([]);
        pushTrace('quizGenerator', `newFlashcards(${res.source})`, performance.now() - t0);
        setStatus({
          message: res.notice
            ? `${nextCards.length} novos flashcards prontos para memorizar! ${res.notice}`
            : `${nextCards.length} novos flashcards prontos para memorizar!`,
          tone: res.notice ? 'neutral' : 'success',
        });
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateNewQuizSameSubject = async () => {
    if (!studyPack) return;
    const t0 = performance.now();
    setIsGenerating(true);
    setStatus({
      message: 'Criando um novo quiz inédito com a mesma matéria...',
      tone: 'loading',
    });

    try {
      const avoidTopics = studyPack.questions.map((q) => q.question);
      const res = await runQuizGeneratorSkill({
        text: studyText.trim(),
        attachments,
        student,
        systemInstruction: systemPrompt,
        model: geminiModel,
        mode: 'quiz_only',
        mcCount,
        avoidTopics,
      });

      if (!res.pack) {
        pushTrace('quizGenerator', 'newQuiz(error)', performance.now() - t0, 'error', res.fallbackReason);
        setStatus({
          message: res.fallbackReason || 'Não foi possível gerar um novo quiz.',
          tone: 'error',
        });
        return;
      }

      const nextQuestions = res.pack.questions || [];
      if (nextQuestions.length > 0) {
        setStudyPack((prev) => (prev ? { ...prev, questions: nextQuestions } : prev));
        setCurrentQuestionIndex(0);
        setAnswers(new Array(nextQuestions.length).fill(null));
        setEliminatedOptions({});
        setEssayAttempts({});
        setRevisionStates({});
        setEssayDrafts({});
        setShowSummary(false);
        setReportData(null);
        setCombo(0);
        setMaxCombo(0);
        setMascotEvent('thinking');
        setActiveTab('quiz');
        pushTrace('quizGenerator', `newQuiz(${res.source})`, performance.now() - t0);
        setStatus({
          message: res.notice ? `Novo quiz criado com sucesso! ${res.notice}` : 'Novo quiz criado com sucesso!',
          tone: res.notice ? 'neutral' : 'success',
        });
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStudyAnotherSubject = () => {
    setAttachments([]);
    setStudyText('');
    setStudyPack(null);
    setCurrentQuestionIndex(0);
    setAnswers([]);
    setEliminatedOptions({});
    setEssayAttempts({});
    setRevisionStates({});
    setEssayDrafts({});
    setCurrentCardIndex(0);
    setIsCardFlipped(false);
    setMasteredCards([]);
    setShowSummary(false);
    setReportData(null);
    setCombo(0);
    setMaxCombo(0);
    setStudent((prev) => ({ ...prev, subject: '', grade: '' }));
    setAutoDetectedFields((prev) => ({ ...prev, grade: false, subject: false }));
    setMascotEvent('idle');
    setActiveTab('quiz');
    setStatus({
      message: 'Pronto! Envie ou cole o material da nova matéria acima.',
      tone: 'neutral',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const previewFilename = getRevisaQuizFilename(reportFormat, attachments, student.name);
  const mascot = buildMascotState(mascotEvent, student.name, combo, stars);

  return (
    <div id="top" className="min-h-screen bg-[#f8fafc] text-slate-900">
      <canvas
        ref={confettiCanvasRef}
        className="fixed inset-0 pointer-events-none z-50"
        aria-hidden="true"
      />

      <HeaderBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        showAgentPanel={showAgentPanel}
        onToggleAgentPanel={() => setShowAgentPanel((v) => !v)}
        stars={stars}
        combo={combo}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <AgentConfigPanel
          isOpen={showAgentPanel}
          onClose={() => setShowAgentPanel(false)}
          geminiModel={geminiModel}
          onChangeModel={(m) => {
            setGeminiModel(m);
            localStorage.setItem(STORAGE_KEYS.geminiModel, m);
          }}
          geminiConfigured={geminiConfigured}
          directKeySaved={directKeySaved}
          onSaveDirectKey={(key) => {
            setStoredGeminiApiKey(key);
            setDirectKeySaved(getStoredGeminiApiKey().length > 0);
            setStatus({
              message:
                'Chave Gemini salva neste aparelho. Modo direto ativo: já pode anexar documentos e iniciar a missão!',
              tone: 'success',
            });
            pushTrace('quizGenerator', 'saveDirectKey', 2);
          }}
          onClearDirectKey={() => {
            clearStoredGeminiApiKey();
            setDirectKeySaved(false);
            setStatus({
              message:
                'Chave Gemini removida deste aparelho. Sem servidor neste endereço, os anexos voltam a depender do AI Studio.',
              tone: 'neutral',
            });
            pushTrace('quizGenerator', 'clearDirectKey', 2);
          }}
          backendConfigured={isBackendConfigured()}
          accessCodeSaved={accessCodeSaved}
          onSaveAccessCode={(code) => {
            setStoredAccessCode(code);
            setAccessCodeSaved(getStoredAccessCode().length > 0);
            setStatus({
              message: 'Código de acesso salvo neste aparelho. Já pode anexar o material e iniciar a missão!',
              tone: 'success',
            });
            pushTrace('quizGenerator', 'saveAccessCode', 2);
          }}
          onClearAccessCode={() => {
            clearStoredAccessCode();
            setAccessCodeSaved(false);
            setStatus({ message: 'Código de acesso removido deste aparelho.', tone: 'neutral' });
            pushTrace('quizGenerator', 'clearAccessCode', 2);
          }}
          systemPrompt={systemPrompt}
          onChangeSystemPrompt={(val) => {
            setSystemPrompt(val);
            localStorage.setItem(STORAGE_KEYS.gemPrompt, val);
          }}
          onResetSystemPrompt={() => {
            setSystemPrompt(DEFAULT_GEM_PROMPT);
            localStorage.setItem(STORAGE_KEYS.gemPrompt, DEFAULT_GEM_PROMPT);
            setStatus({ message: 'Instruções pedagógicas restauradas.', tone: 'success' });
          }}
          reportFormat={reportFormat}
          onChangeReportFormat={(fmt) => {
            setReportFormat(fmt);
            localStorage.setItem(STORAGE_KEYS.reportFormat, fmt);
          }}
          previewFilename={previewFilename}
          autoGenerateFile={autoGenerateFile}
          onToggleAutoGenerateFile={(checked) => {
            setAutoGenerateFile(checked);
            localStorage.setItem(STORAGE_KEYS.autoGenerateFile, String(checked));
          }}
          folderName={directoryHandle?.name || null}
          onPickFolder={handlePickFolder}
          onClearFolder={() => {
            setDirectoryHandle(null);
            setStatus({ message: 'Pasta desvinculada.', tone: 'neutral' });
          }}
          onTestExport={() => exportReport({ forceDownloadOnly: true })}
          trace={trace}
          onClearTrace={() => setTrace([])}
        />

        <StudySetupCard
          student={student}
          onChangeStudent={setStudent}
          autoDetectedFields={autoDetectedFields}
          attachments={attachments}
          onFilesAdded={handleFilesAdded}
          onRemoveAttachment={handleRemoveAttachment}
          onClearAttachments={() => {
            setAttachments([]);
            setStatus({ message: 'Anexos removidos.', tone: 'neutral' });
          }}
          studyText={studyText}
          onChangeStudyText={(val) => {
            setStudyText(val);
            applyDetectedMetadata(detectMetadataLocallyFromHints(val));
          }}
          mcCount={mcCount}
          onChangeMcCount={(count) => {
            const safe = Math.max(0, Math.min(10, Math.round(count)));
            setMcCount(safe);
            localStorage.setItem(STORAGE_KEYS.mcCount, String(safe));
          }}
          folderName={directoryHandle?.name || null}
          onPickFolder={handlePickFolder}
          previewFilename={previewFilename}
          status={status}
          isGenerating={isGenerating}
          onGenerate={handleGenerateStudyPack}
        />

        {/* Abas Mobile / Workspace */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('quiz')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'quiz'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>Quiz (10 Questões)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('flashcards')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'flashcards'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Flashcards 3D</span>
            </button>
          </div>
        </div>

        <MascotBanner
          mascot={mascot}
          student={student}
          autoRead={autoRead}
          onToggleAutoRead={() => {
            const next = !autoRead;
            setAutoRead(next);
            if (next && studyPack && activeTab === 'quiz') {
              handleSpeakCurrentQuestion();
            }
          }}
          voiceRate={voiceRate}
          onChangeVoiceRate={(rate) => {
            setVoiceRate(rate);
            localStorage.setItem(STORAGE_KEYS.voiceRate, String(rate));
          }}
        />

        {activeTab === 'quiz' ? (
          <QuizStage
            studyPack={studyPack}
            currentIndex={currentQuestionIndex}
            answers={answers}
            eliminatedOptions={eliminatedOptions}
            revisionStates={revisionStates}
            essayDrafts={essayDrafts}
            onChangeEssayDraft={(idx, val) =>
              setEssayDrafts((prev) => ({ ...prev, [idx]: val }))
            }
            showSummary={showSummary}
            reportData={reportData}
            reportStatusText={reportStatusText}
            maxCombo={maxCombo}
            isGradingEssay={isGradingEssay}
            isDictating={isDictating}
            onSelectIndex={handleSelectQuestionIndex}
            onSelectMcOption={handleSelectMcOption}
            onSubmitEssay={handleSubmitEssay}
            onDictateEssay={handleDictateEssay}
            onUseFiftyFifty={handleUseFiftyFifty}
            onSpeakQuestion={handleSpeakCurrentQuestion}
            onFinishQuiz={handleFinishQuiz}
            onRestartQuiz={handleRestartQuiz}
            onDownloadReport={() => exportReport({ forceDownloadOnly: true })}
            onSaveReportToFolder={async () => {
              if (!directoryHandle) {
                await handlePickFolder();
              } else {
                await exportReport();
              }
            }}
            onCopyReport={() => exportReport({ copyOnly: true })}
          />
        ) : (
          <FlashcardsStage
            studyPack={studyPack}
            subject={student.subject}
            currentCardIndex={currentCardIndex}
            isFlipped={isCardFlipped}
            masteredCards={masteredCards}
            isRegenerating={isGenerating}
            onSelectCard={(idx) => {
              setCurrentCardIndex(idx);
              setIsCardFlipped(false);
            }}
            onFlip={() => setIsCardFlipped((f) => !f)}
            onPrevCard={() => {
              if (!studyPack) return;
              const len = studyPack.flashcards.length;
              setCurrentCardIndex((idx) => (idx - 1 + len) % len);
              setIsCardFlipped(false);
            }}
            onNextCard={() => {
              if (!studyPack) return;
              const len = studyPack.flashcards.length;
              setCurrentCardIndex((idx) => (idx + 1) % len);
              setIsCardFlipped(false);
            }}
            onMasterCard={() => {
              if (!studyPack) return;
              const safeIdx = currentCardIndex % studyPack.flashcards.length;
              if (!masteredCards.includes(safeIdx)) {
                const updated = [...masteredCards, safeIdx];
                setMasteredCards(updated);
                updateStars(1);
                if (soundEnabled) playSoundEffect('correct', combo || 1);
                launchConfetti(
                  confettiCanvasRef.current,
                  updated.length >= studyPack.flashcards.length ? 'grand' : 'normal',
                );
                pushTrace('gamification', 'masterFlashcard', 2);

                const len = studyPack.flashcards.length;
                if (updated.length < len) {
                  // Avança automaticamente para o próximo cartão ainda não memorizado
                  let nextIdx = (safeIdx + 1) % len;
                  for (let step = 1; step <= len; step++) {
                    const candidate = (safeIdx + step) % len;
                    if (!updated.includes(candidate)) {
                      nextIdx = candidate;
                      break;
                    }
                  }
                  setCurrentCardIndex(nextIdx);
                  setIsCardFlipped(false);
                  setStatus({
                    message: `Cartão memorizado! (${updated.length}/${len}) +1 estrela!`,
                    tone: 'success',
                  });
                } else {
                  setMascotEvent('finish');
                  setStatus({
                    message: `Parabéns! Todos os ${len} flashcards foram memorizados!`,
                    tone: 'success',
                  });
                }
              }
            }}
            onSpeakCard={() => {
              if (!studyPack) return;
              const cards = studyPack.flashcards;
              const card = cards[currentCardIndex % cards.length];
              const txt = isCardFlipped ? `${card.back}. Dica: ${card.tip}` : card.front;
              speakText(txt, voiceRate);
            }}
            onResetMastered={() => {
              setMasteredCards([]);
              setCurrentCardIndex(0);
              setIsCardFlipped(false);
            }}
            onGenerateMoreFlashcards={handleGenerateMoreFlashcards}
            onGenerateNewQuizSameSubject={handleGenerateNewQuizSameSubject}
            onStudyAnotherSubject={handleStudyAnotherSubject}
          />
        )}
      </main>
    </div>
  );
}
