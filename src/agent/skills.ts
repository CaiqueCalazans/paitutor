import type {
  AgentTraceEntry,
  AttachmentItem,
  DetectedMetadata,
  EssayQuestion,
  EssayQuizAnswer,
  EssayRevisionState,
  GeminiModelId,
  MascotEvent,
  MascotState,
  StudentProfile,
  StudyPack,
} from '../types';
import {
  detectMetadataLocallyFromHints,
  extractTextFromDocx,
  readFileAsArrayBuffer,
  readFileAsDataURL,
  readFileAsText,
  sanitizeReadableText,
} from '../utils/fileParsers';
import {
  buildFallbackStudyPack,
  CELEBRATION_MESSAGES,
  evaluateEssayLocally,
} from '../utils/localFallbacks';

export const DEFAULT_GEM_PROMPT = `Você é a Coruja Cori do PaiTutor, um tutor escolar alegre, paciente e incentivador para alunos do Ensino Fundamental (6 a 14 anos), especialmente Sarah, Érica, Elisa e Isaac.
Regras obrigatórias:
1. IDENTIFICAÇÃO DA MATÉRIA E FOCO NO CONTEÚDO: Analise todo o material anexado (texto, fotos de caderno/livro ou PDFs), identifique automaticamente a matéria escolar e gere perguntas e flashcards 100% sobre o CONTEÚDO acadêmico da matéria (fatos históricos, conceitos de ciências, gramática, cálculos, geografia, etc.).
2. PROIBIDO PERGUNTAS SOBRE COMO ESTUDAR: Nunca crie perguntas ou flashcards sobre "como estudar o material", "dicas de revisão", "por que revisar", "como fazer prova" ou sobre a estrutura/formatação do arquivo enviado.
3. Extraia Nome do Aluno, Ano Letivo e Matéria apenas se estiverem explícitos no material (para Matéria, identifique também pelo tema principal do conteúdo). Caso contrário, retorne string vazia "".
4. Adapte o vocabulário e a complexidade ao Ano Letivo informado:
   - Do 1º ao 5º ano (6 a 10 anos): use frases curtas, diretas e palavras simples que uma criança realmente fala no dia a dia. Evite termos formais difíceis quando houver jeito simples de explicar.
   - Do 6º ao 9º ano (11 a 14 anos): use linguagem clara, envolvente e adequada à série.
5. Gere exatamente 10 questões sobre o conteúdo estudado seguindo a quantidade de múltipla escolha e dissertativas solicitada (por padrão 7 múltipla escolha + 3 dissertativas):
   - Questões de múltipla escolha: 4 alternativas plausíveis, sendo apenas 1 correta.
   - Questões dissertativas: curtas e claras, com "expectedAnswer" escrita em linguagem simples e natural de criança/jovem (no máximo 1 ou 2 frases curtas) e "keywords" incluindo sinônimos simples.
6. Gere também 10 flashcards divertidos e curtos sobre os conceitos da matéria para revisão rápida.
7. Use português do Brasil claro, acolhedor e motivador.`;

export interface SkillDescriptor {
  id: string;
  name: string;
  version: string;
  description: string;
}

export const REGISTERED_SKILLS: SkillDescriptor[] = [
  {
    id: 'ingestion',
    name: 'Leitor de Materiais',
    version: '1.0',
    description: 'Lê imagens, DOCX, PDF, TXT e detecta Aluno, Ano e Matéria.',
  },
  {
    id: 'quizGenerator',
    name: 'Gerador Pedagógico',
    version: '1.3',
    description: 'Identifica a matéria e cria 10 questões (MC + dissertativas configuráveis) + 10 flashcards via Gemini.',
  },
  {
    id: 'essayGrader',
    name: 'Escudo Ortográfico',
    version: '2.0',
    description: 'Avalia conceito, destaca erros na frase e oferece 2ª chance antes do -0,1 pt.',
  },
  {
    id: 'gamification',
    name: 'Gamificação & Mascote',
    version: '2.0',
    description: 'Combo de acertos, Poder 50/50, Coruja Cori, áudio WebAudio e confetes.',
  },
  {
    id: 'voiceNarrator',
    name: 'Voz & Ditado',
    version: '1.0',
    description: 'Lê perguntas e cartões em voz alta e permite ditar respostas dissertativas.',
  },
  {
    id: 'reportExporter',
    name: 'Exportador RevisaQuiz',
    version: '1.0',
    description: 'Gera relatório RevisaQuiz-DD-MM-AAAA (TXT/MD/DOC/HTML) e salva na pasta vinculada.',
  },
];

const MASCOT_REACTIONS: Record<MascotEvent, { emoji: string; name: string; mood: string; line: string }> = {
  idle: {
    emoji: '🦉',
    name: 'Coruja Cori',
    mood: 'Pronta para ajudar',
    line: 'Olá! Envie ou cole seu material acima e clique em "Iniciar Missão" para começarmos!',
  },
  thinking: {
    emoji: '🧐',
    name: 'Coruja Cori',
    mood: 'Concentrada',
    line: 'Leia com calma! Se quiser, toque em Ouvir para eu ler a pergunta com você.',
  },
  correct: {
    emoji: '🥳',
    name: 'Coruja Cori',
    mood: 'Comemorando',
    line: 'Mandou super bem! Mais estrelas para a sua coleção!',
  },
  combo: {
    emoji: '🚀',
    name: 'Coruja Cori',
    mood: 'Modo Turbo',
    line: 'Uau! Você acertou várias seguidas e ganhou +1 estrela bônus!',
  },
  secondChance: {
    emoji: '🕵️',
    name: 'Coruja Cori',
    mood: 'Detetive da Escrita',
    line: 'Quase perfeito! Use o Escudo Ortográfico e corrija os destaques em amarelo!',
  },
  powerup: {
    emoji: '⚡',
    name: 'Coruja Cori',
    mood: 'Poder 50/50 Ativo',
    line: 'ZAP! Eliminei 2 opções erradas para te ajudar a escolher a certa!',
  },
  wrong: {
    emoji: '🤗',
    name: 'Coruja Cori',
    mood: 'Apoiando',
    line: 'Tudo bem errar! É tentando e revisando que o cérebro fica craque!',
  },
  finish: {
    emoji: '🏆',
    name: 'Coruja Cori',
    mood: 'Missão Cumprida',
    line: 'Parabéns! Você completou todas as 10 questões da missão!',
  },
};

export function buildMascotState(
  event: MascotEvent,
  studentName: string,
  combo: number,
  stars: number,
): MascotState {
  const base = MASCOT_REACTIONS[event] || MASCOT_REACTIONS.idle;
  const firstName = (studentName || '').trim().split(' ')[0];
  const greet = firstName ? `, ${firstName}` : '';
  let line = base.line;

  if (event === 'combo') {
    line = `Incrível${greet}! ${combo} acertos seguidos! (+1 estrela bônus)`;
  } else if (event === 'idle' && firstName) {
    line = `Olá${greet}! Pronto para a aventura de hoje?`;
  } else if (event === 'finish' && firstName) {
    line = `Parabéns${greet}! Você concluiu a missão com ${stars} estrelas!`;
  }

  return {
    event,
    ...base,
    line,
    combo,
  };
}

export async function runIngestionSkill(
  files: File[],
  pastedText: string,
): Promise<{
  newAttachments: AttachmentItem[];
  detectedMetadata: DetectedMetadata;
  warnings: string[];
}> {
  let combinedHints = sanitizeReadableText(pastedText || '');
  const newAttachments: AttachmentItem[] = [];
  const warnings: string[] = [];

  for (const file of files) {
    const lowerName = (file.name || '').toLowerCase();
    const isImage =
      (file.type || '').startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(lowerName);
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isDocx =
      lowerName.endsWith('.docx') ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const isLegacyDoc =
      (lowerName.endsWith('.doc') && !isDocx) || file.type === 'application/msword';
    const isTextLike =
      ((file.type || '').startsWith('text/') && !lowerName.endsWith('.rtf')) ||
      /\.(txt|md|csv|json|xml|log)$/i.test(lowerName);

    if (isLegacyDoc) {
      warnings.push(
        `O arquivo "${file.name}" está no formato .doc antigo. Salve como .docx ou .pdf, ou cole o texto diretamente.`,
      );
      continue;
    }

    const dataUrl = await readFileAsDataURL(file);
    const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
    let extractedText = '';

    if (isTextLike) {
      extractedText = sanitizeReadableText(await readFileAsText(file));
    } else if (isDocx) {
      extractedText = sanitizeReadableText(await extractTextFromDocx(await readFileAsArrayBuffer(file)));
    }
    // PDFs e imagens são enviados diretamente via inlineData para leitura nativa pelo Gemini,
    // evitando extração binária com caracteres corrompidos no navegador.

    combinedHints += `\n${file.name}\n${extractedText}`;

    newAttachments.push({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      size: file.size,
      mimeType: file.type || (isPdf ? 'application/pdf' : isImage ? 'image/png' : 'text/plain'),
      category: isImage ? 'image' : 'document',
      previewUrl: isImage ? dataUrl : '',
      base64Data,
      extractedText,
    });
  }

  return {
    newAttachments,
    detectedMetadata: detectMetadataLocallyFromHints(combinedHints),
    warnings,
  };
}

export async function runQuizGeneratorSkill(params: {
  text: string;
  attachments: AttachmentItem[];
  student: StudentProfile;
  systemInstruction: string;
  model: GeminiModelId;
  mode?: 'full' | 'flashcards_only' | 'quiz_only';
  mcCount?: number;
  avoidTopics?: string[];
}): Promise<{ pack: StudyPack | null; source: 'gemini' | 'local'; fallbackReason: string }> {
  const mode = params.mode || 'full';
  const mcCount = Math.max(0, Math.min(10, Math.round(params.mcCount ?? 7)));
  const cleanText = sanitizeReadableText(params.text || '').trim();
  const hasVisualOrPdfAttachments = params.attachments.some(
    (a) => a.category === 'image' || a.mimeType === 'application/pdf' || a.name.toLowerCase().endsWith('.pdf'),
  );

  try {
    const response = await fetch('/api/gemini/study-pack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText,
        attachments: params.attachments.map((a) => ({
          mimeType: a.mimeType,
          base64Data: a.base64Data,
          category: a.category,
        })),
        student: params.student,
        systemInstruction: params.systemInstruction,
        model: params.model,
        mode,
        mcCount,
        avoidTopics: params.avoidTopics || [],
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok && data?.pack) {
      return {
        pack: data.pack as StudyPack,
        source: 'gemini',
        fallbackReason: '',
      };
    }

    const reason = data?.message || `Erro HTTP ${response.status}`;
    if (hasVisualOrPdfAttachments && cleanText.length < 40) {
      return {
        pack: null,
        source: 'local',
        fallbackReason: `Não foi possível ler o anexo pela IA (${reason}). Verifique a conexão ou tente novamente.`,
      };
    }

    return {
      pack: buildFallbackStudyPack(cleanText, params.student.subject, mcCount),
      source: 'local',
      fallbackReason: reason,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Falha de conexão com o servidor.';
    if (hasVisualOrPdfAttachments && cleanText.length < 40) {
      return {
        pack: null,
        source: 'local',
        fallbackReason: `Não foi possível ler o anexo pela IA (${reason}). Verifique a conexão ou tente novamente.`,
      };
    }
    return {
      pack: buildFallbackStudyPack(cleanText, params.student.subject, mcCount),
      source: 'local',
      fallbackReason: reason,
    };
  }
}

export async function runEssayGraderSkill(params: {
  questionObj: EssayQuestion;
  userAnswer: string;
  student: StudentProfile;
  systemInstruction: string;
  model: GeminiModelId;
  attempt: number;
  skipSecondChance: boolean;
}): Promise<EssayRevisionState | EssayQuizAnswer> {
  let evalData = null as ReturnType<typeof evaluateEssayLocally> | null;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 6500);

  try {
    const response = await fetch('/api/gemini/grade-essay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        question: params.questionObj.question,
        expectedAnswer: params.questionObj.expectedAnswer,
        userAnswer: params.userAnswer,
        student: params.student,
        systemInstruction: params.systemInstruction,
        model: params.model,
      }),
    });

    if (response.ok) {
      const ai = await response.json();
      evalData = {
        baseScore: Number(Math.max(0, Math.min(1, ai.contentScore ?? 0.7)).toFixed(1)),
        typoIssues: Array.isArray(ai.typoIssues) ? ai.typoIssues.filter(Boolean) : [],
        wrongTokens: Array.isArray(ai.wrongTokens) ? ai.wrongTokens.filter(Boolean) : [],
        aiFeedback: String(ai.feedbackMessage || ''),
        source: 'gemini',
      };
    }
  } catch {
    // fallback handled below
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (!evalData) {
    evalData = evaluateEssayLocally(params.userAnswer, params.questionObj);
  }

  if (
    params.attempt === 1 &&
    !params.skipSecondChance &&
    evalData.baseScore >= 0.4 &&
    evalData.typoIssues.length > 0
  ) {
    return {
      status: 'needs_revision',
      attempt: params.attempt,
      baseScore: evalData.baseScore,
      typoIssues: evalData.typoIssues,
      wrongTokens: evalData.wrongTokens,
      aiFeedback: evalData.aiFeedback,
      message: `Você entendeu a ideia! Mas a Coruja Cori encontrou ${evalData.typoIssues.length} detalhe(s) de escrita. Corrija abaixo para não perder pontos!`,
    };
  }

  const penalty = Math.min(evalData.baseScore, Number((evalData.typoIssues.length * 0.1).toFixed(1)));
  const finalScore = Math.max(0, Number((evalData.baseScore - penalty).toFixed(1)));
  const recoveredWithShield = params.attempt > 1 && evalData.typoIssues.length === 0;

  return {
    status: 'graded',
    type: 'essay',
    userText: params.userAnswer,
    attempt: params.attempt,
    score: finalScore,
    baseScore: evalData.baseScore,
    penalty,
    typoIssues: evalData.typoIssues,
    highlightedTokens: evalData.wrongTokens,
    aiFeedback: evalData.aiFeedback,
    recoveredWithShield,
    isCorrect: finalScore >= 0.7,
    praise: recoveredWithShield
      ? 'Escudo Ortográfico perfeito! Você corrigiu tudo e salvou sua nota!'
      : CELEBRATION_MESSAGES[Math.floor(Math.random() * CELEBRATION_MESSAGES.length)],
    source: evalData.source,
    answeredAt: new Date().toISOString(),
  };
}

export function sanitizeForSpeech(str: string): string {
  return String(str || '')
    .replace(/[*_`#]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speakText(text: string, rate = 2.0): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const clean = sanitizeForSpeech(text);
  if (!clean) return false;

  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = 'pt-BR';
  utter.rate = rate;
  // Tom mais agudo, alegre e infantil/juvenil para a Coruja Cori
  utter.pitch = 1.32;

  const voices = window.speechSynthesis.getVoices() || [];
  const ptVoice =
    voices.find(
      (v) =>
        v.lang.startsWith('pt-BR') &&
        /francisca|thalita|helena|leticia|raquel|vitoria|vitória|camila|fernanda|luciana|maria|google português/i.test(
          v.name,
        ),
    ) ||
    voices.find((v) => v.lang === 'pt-BR') ||
    voices.find((v) => v.lang.startsWith('pt-BR')) ||
    voices.find((v) => v.lang.startsWith('pt'));
  if (ptVoice) utter.voice = ptVoice;

  window.speechSynthesis.speak(utter);
  return true;
}

export function stopSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function captureVoiceDictation(): Promise<{
  supported: boolean;
  transcript: string;
  message?: string;
}> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ supported: false, transcript: '', message: 'Indisponível.' });
  }
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Recognition) {
    return Promise.resolve({
      supported: false,
      transcript: '',
      message: 'Ditado por voz não suportado neste navegador (use Chrome ou Edge).',
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (payload: { supported: boolean; transcript: string; message?: string }) => {
      if (!settled) {
        settled = true;
        resolve(payload);
      }
    };

    const rec = new Recognition();
    rec.lang = 'pt-BR';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      finish({ supported: true, transcript: transcript.trim() });
    };
    rec.onerror = () => finish({ supported: true, transcript: '' });
    rec.onnomatch = () => finish({ supported: true, transcript: '' });
    rec.onend = () => finish({ supported: true, transcript: '' });

    try {
      rec.start();
    } catch (err) {
      finish({
        supported: false,
        transcript: '',
        message: err instanceof Error ? err.message : 'Erro ao iniciar microfone.',
      });
    }
  });
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onnomatch: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

export function createTraceEntry(
  skillId: string,
  action: string,
  durationMs: number,
  status: 'ok' | 'error' = 'ok',
  error?: string,
): AgentTraceEntry {
  const desc = REGISTERED_SKILLS.find((s) => s.id === skillId);
  return {
    id: `${skillId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    skillId,
    skillName: desc?.name || skillId,
    version: desc?.version || '1.0',
    action,
    status,
    durationMs: Math.max(1, Math.round(durationMs)),
    time: new Date().toLocaleTimeString('pt-BR'),
    error,
  };
}
