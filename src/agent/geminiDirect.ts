import type { GeminiModelId, StudentProfile, StudyPack, StudyQuestion } from '../types';
import {
  generateBalancedCorrectSlots,
  placeOptionAtBalancedSlot,
} from '../utils/localFallbacks';

// --- Modo direto (GitHub Pages) --------------------------------------------
// O GitHub Pages hospeda só a parte visual do PaiTutor: não há servidor
// /api para receber os anexos (o POST volta HTTP 405). Neste modo, o
// navegador chama a API do Gemini diretamente, usando a chave que o
// responsável salvou NESTE aparelho (localStorage). A chave nunca entra no
// repositório nem é enviada para outro lugar além da API do Gemini.
// Recomendação: restringir a chave ao domínio do site
// (ex.: caiquecalazans.github.io) no Google Cloud / AI Studio.

export const GEMINI_API_KEY_STORAGE_KEY = 'paitutor_gemini_api_key';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const FALLBACK_MODEL: GeminiModelId = 'gemini-3.1-flash-lite';

export function getStoredGeminiApiKey(): string {
  try {
    return (localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setStoredGeminiApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
    }
  } catch {
    // localStorage indisponível (modo privado etc.): o modo direto fica off.
  }
}

export function clearStoredGeminiApiKey(): void {
  setStoredGeminiApiKey('');
}

export interface DirectAttachment {
  mimeType: string;
  base64Data: string;
  category?: string;
}

export interface StudyPackPayload {
  text: string;
  attachments: DirectAttachment[];
  student: StudentProfile;
  systemInstruction: string;
  model: GeminiModelId;
  mode: 'full' | 'flashcards_only' | 'quiz_only';
  mcCount: number;
  avoidTopics: string[];
}

export interface GradeEssayPayload {
  question: string;
  expectedAnswer: string;
  userAnswer: string;
  student: StudentProfile;
  systemInstruction: string;
  model: GeminiModelId;
}

export interface GradeEssayResult {
  contentScore: number;
  typoIssues: string[];
  wrongTokens: string[];
  feedbackMessage: string;
}

class GeminiDirectError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function friendlyGeminiError(status: number, apiMessage: string): string {
  if (status === 400 || status === 401 || status === 403) {
    return 'Chave Gemini inválida ou sem permissão para este site. Confira a chave salva no Painel do Agente e, se ela tiver restrição de domínio, libere o endereço desta página.';
  }
  if (status === 404) {
    return 'Modelo Gemini não encontrado para esta chave. Troque o modelo no Painel do Agente e tente de novo.';
  }
  if (status === 429) {
    return 'Limite de uso da chave Gemini atingido por agora. Aguarde um pouco e tente novamente.';
  }
  return apiMessage || `Erro HTTP ${status} ao falar com o Gemini.`;
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

async function callGeminiDirect(params: {
  apiKey: string;
  model: string;
  systemInstruction?: string;
  parts: GeminiPart[];
  responseSchema: Record<string, unknown>;
  thinkingLevel: 'LOW' | 'MINIMAL';
  signal?: AbortSignal;
}): Promise<Record<string, unknown>> {
  const response = await fetch(
    `${GEMINI_API_BASE}/models/${encodeURIComponent(params.model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // A chave vai no cabeçalho, nunca na URL (para não parar em logs).
        'x-goog-api-key': params.apiKey,
      },
      signal: params.signal,
      body: JSON.stringify({
        ...(params.systemInstruction?.trim()
          ? { systemInstruction: { parts: [{ text: params.systemInstruction.trim() }] } }
          : {}),
        contents: [{ role: 'user', parts: params.parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
          thinkingConfig: { thinkingLevel: params.thinkingLevel },
        },
      }),
    },
  );

  const data = (await response.json().catch(() => ({}))) as Record<string, any>;
  if (!response.ok) {
    const apiMessage = String(data?.error?.message || '');
    throw new GeminiDirectError(friendlyGeminiError(response.status, apiMessage), response.status);
  }

  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((part: { text?: string }) => part?.text || '')
    .join('')
    .trim();
  if (!text) {
    throw new GeminiDirectError('O Gemini não retornou conteúdo. Tente novamente.', 502);
  }
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new GeminiDirectError('O Gemini retornou um conteúdo inválido. Tente novamente.', 502);
  }
}

const STUDY_PACK_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    detectedMetadata: {
      type: 'OBJECT',
      properties: {
        studentName: { type: 'STRING' },
        grade: { type: 'STRING' },
        subject: { type: 'STRING' },
      },
      required: ['studentName', 'grade', 'subject'],
    },
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: { type: 'STRING', enum: ['mc', 'essay'] },
          question: { type: 'STRING' },
          correctAnswer: { type: 'STRING' },
          distractors: { type: 'ARRAY', items: { type: 'STRING' } },
          expectedAnswer: { type: 'STRING' },
          keywords: { type: 'ARRAY', items: { type: 'STRING' } },
          hint: { type: 'STRING' },
          explanation: { type: 'STRING' },
        },
        required: ['type', 'question', 'hint', 'explanation'],
      },
    },
    flashcards: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          front: { type: 'STRING' },
          back: { type: 'STRING' },
          tip: { type: 'STRING' },
        },
        required: ['front', 'back', 'tip'],
      },
    },
  },
  required: ['detectedMetadata', 'questions', 'flashcards'],
};

const GRADE_ESSAY_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    contentScore: { type: 'NUMBER' },
    spellingErrors: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          wrong: { type: 'STRING' },
          correct: { type: 'STRING' },
        },
        required: ['wrong', 'correct'],
      },
    },
    feedbackMessage: { type: 'STRING' },
  },
  required: ['contentScore', 'spellingErrors', 'feedbackMessage'],
};

export function buildStudyPackPrompt(payload: StudyPackPayload): string {
  const { student, mode, mcCount } = payload;
  const essayCount = 10 - mcCount;
  const avoidBlock =
    payload.avoidTopics.length > 0
      ? `\nEvite repetir exatamente estes tópicos/perguntas já estudados:\n- ${payload.avoidTopics.slice(0, 20).join('\n- ')}`
      : '';
  const subjectOnlyRule = `IMPORTANTE: Identifique automaticamente qual é a matéria escolar do material abaixo (preencha "detectedMetadata.subject") e crie TODO o conteúdo exclusivamente sobre os conceitos acadêmicos dessa matéria. É TERMINANTEMENTE PROIBIDO criar perguntas ou flashcards sobre "como estudar o material", "dicas de revisão", "organização de estudos" ou sobre o formato do arquivo.`;
  const questionDistributionLines =
    mcCount === 10
      ? `- TODAS as 10 questões (índices 0 a 9) DEVEM ser type="mc", preenchendo "correctAnswer" com a ÚNICA alternativa correta e "distractors" com exatamente 3 alternativas erradas plausíveis. Não gere questões "essay".`
      : mcCount === 0
        ? `- TODAS as 10 questões (índices 0 a 9) DEVEM ser type="essay", com "expectedAnswer" simples e natural de criança e "keywords". Não gere questões "mc".`
        : `- Índices 0 a ${mcCount - 1} (${mcCount} questões): type="mc", preencha "correctAnswer" com a ÚNICA alternativa correta e "distractors" com exatamente 3 alternativas erradas plausíveis.
- Índices ${mcCount} a 9 (${essayCount} questões): type="essay", com "expectedAnswer" simples e natural de criança e "keywords".`;
  const material = payload.text || '(Analise as imagens e PDFs anexados abaixo)';
  const context = `Contexto do aluno: Nome="${student.name || ''}", Ano Letivo="${student.grade || ''}", Matéria="${student.subject || ''}".
${subjectOnlyRule}`;

  if (mode === 'flashcards_only') {
    return `${context}
Gere exatamente 10 NOVOS flashcards inéditos e curtos em "flashcards" sobre os conceitos acadêmicos do material abaixo (deixe "questions" como array vazio []).${avoidBlock}

Material textual:
${material}`;
  }
  if (mode === 'quiz_only') {
    return `${context}
Gere exatamente 10 NOVAS questões inéditas sobre o conteúdo acadêmico do material abaixo (deixe "flashcards" como array vazio []), respeitando obrigatoriamente esta proporção (${mcCount} múltipla escolha e ${essayCount} dissertativas):
${questionDistributionLines}${avoidBlock}

Material textual:
${material}`;
  }
  return `${context}
Gere exatamente 10 questões e 10 flashcards sobre o conteúdo acadêmico do material abaixo, respeitando obrigatoriamente esta proporção (${mcCount} múltipla escolha e ${essayCount} dissertativas):
${questionDistributionLines}
- 10 flashcards em "flashcards" com conceitos da matéria.

Material textual:
${material}`;
}

// Mesma normalização que o servidor faz: embaralha as alternativas com
// gabarito balanceado e completa campos que o modelo deixar vazios.
export function normalizeStudyPackResponse(
  parsed: Record<string, any>,
  mode: StudyPackPayload['mode'],
  mcCount: number,
): StudyPack {
  const metadata = parsed?.detectedMetadata || {};
  let questions: StudyQuestion[] = [];

  if (mode !== 'flashcards_only') {
    if (!Array.isArray(parsed?.questions) || parsed.questions.length < 10) {
      throw new GeminiDirectError(
        'O modelo retornou menos de 10 questões. Tente novamente.',
        502,
      );
    }
    const targetSlots = generateBalancedCorrectSlots(Math.min(mcCount, parsed.questions.length));
    questions = parsed.questions.slice(0, 10).map((q: Record<string, unknown>, idx: number) => {
      if (idx < mcCount) {
        const correctText = String(q.correctAnswer || '').trim() || 'Alternativa correta';
        const distractors = Array.isArray(q.distractors)
          ? q.distractors
              .map((d) => String(d || '').trim())
              .filter((d) => d.length > 0 && d.toLowerCase() !== correctText.toLowerCase())
          : [];
        while (distractors.length < 3) {
          distractors.push(`Nenhuma das anteriores (${distractors.length + 1})`);
        }
        const placed = placeOptionAtBalancedSlot(
          [correctText, ...distractors.slice(0, 3)],
          0,
          targetSlots[idx] ?? 0,
        );
        return {
          id: idx + 1,
          type: 'mc' as const,
          question: String(q.question || `Questão ${idx + 1}`),
          options: placed.options,
          correctIndex: placed.correctIndex,
          hint: String(q.hint || 'Releia o material com calma!'),
          explanation: String(q.explanation || 'Confira os detalhes no material.'),
        };
      }
      return {
        id: idx + 1,
        type: 'essay' as const,
        question: String(q.question || `Questão dissertativa ${idx + 1}`),
        expectedAnswer: String(q.expectedAnswer || ''),
        keywords: Array.isArray(q.keywords) ? q.keywords.map(String) : [],
        hint: String(q.hint || 'Escreva frase completa com acentuação e ponto final.'),
        explanation: String(q.explanation || q.expectedAnswer || ''),
      };
    });
  }

  const flashcards =
    mode === 'quiz_only'
      ? []
      : Array.isArray(parsed?.flashcards)
        ? parsed.flashcards.slice(0, 10).map((c: Record<string, unknown>) => ({
            front: String(c.front || 'Conceito de revisão'),
            back: String(c.back || ''),
            tip: String(c.tip || 'Explique com suas palavras antes de virar!'),
          }))
        : [];
  if (mode === 'flashcards_only' && flashcards.length === 0) {
    throw new GeminiDirectError('O modelo não retornou novos flashcards. Tente novamente.', 502);
  }

  return {
    detectedMetadata: {
      studentName: String(metadata.studentName || ''),
      grade: String(metadata.grade || ''),
      subject: String(metadata.subject || ''),
    },
    questions,
    flashcards,
  };
}

export async function generateStudyPackDirect(
  apiKey: string,
  payload: StudyPackPayload,
): Promise<StudyPack> {
  const parts: GeminiPart[] = [{ text: buildStudyPackPrompt(payload) }];
  for (const att of payload.attachments.slice(0, 8)) {
    if (
      att?.base64Data &&
      att?.mimeType &&
      (att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf')
    ) {
      parts.push({ inlineData: { mimeType: att.mimeType, data: att.base64Data } });
    }
  }

  const callModel = (model: GeminiModelId) =>
    callGeminiDirect({
      apiKey,
      model,
      systemInstruction: payload.systemInstruction,
      parts,
      responseSchema: STUDY_PACK_SCHEMA,
      thinkingLevel: model === 'gemini-4-hydrogen' ? 'LOW' : 'MINIMAL',
    });

  let parsed: Record<string, unknown>;
  try {
    parsed = await callModel(payload.model);
  } catch (primaryErr) {
    // Chave inválida/sem permissão não melhora trocando de modelo.
    const status = primaryErr instanceof GeminiDirectError ? primaryErr.status : 0;
    if (payload.model === FALLBACK_MODEL || status === 400 || status === 401 || status === 403) {
      throw primaryErr;
    }
    parsed = await callModel(FALLBACK_MODEL);
  }
  return normalizeStudyPackResponse(parsed, payload.mode, payload.mcCount);
}

export function buildGradeEssayPrompt(payload: GradeEssayPayload): string {
  const gradeLabel = payload.student.grade || 'Ensino Fundamental (9 anos)';
  return `Você é a Coruja Cori avaliando a resposta de uma criança/jovem (${gradeLabel}, ${payload.student.subject || 'Geral'}).
Pergunta: "${payload.question}"
Ideia esperada: "${payload.expectedAnswer}"
Resposta do aluno: "${payload.userAnswer}"

REGRAS DE AVALIAÇÃO:
1. SENTIDO ACIMA DE VOCABULÁRIO FORMAL: Crianças de 8 a 11 anos usam palavras simples do dia a dia (ex.: "a terra estraga e o rio fica sujo" tem o mesmo sentido de "sofre erosão e prejudica a limpeza das águas"). Se o sentido principal estiver certo com palavras simples, dê "contentScore": 1.0!
2. Dê 0.7 se acertou parte da ideia, 0.4 se chegou perto e 0.0 só se estiver errada ou sem relação.
3. "spellingErrors": liste APENAS palavras da resposta do aluno que tenham erro real de ortografia ou acentuação (ex.: {"wrong": "nao", "correct": "não"}). NÃO inclua pontuação ou vírgulas. Se todas as palavras estiverem certas, retorne [].
4. "feedbackMessage": 1 frase curta, carinhosa e animada para a criança.`;
}

// Mesma checagem determinística do servidor (nunca gera falso positivo).
export function normalizeGradeEssayResponse(
  parsed: Record<string, any>,
  userAnswer: string,
): GradeEssayResult {
  const trimmedAnswer = userAnswer.trim();
  const typoIssues: string[] = [];
  const wrongTokens: string[] = [];

  if (
    trimmedAnswer.length > 0 &&
    trimmedAnswer[0] !== trimmedAnswer[0].toUpperCase() &&
    /[a-zà-ú]/.test(trimmedAnswer[0])
  ) {
    typoIssues.push('Iniciar a frase com letra maiúscula.');
  }
  if (trimmedAnswer.length > 0 && !/[.!?]$/.test(trimmedAnswer)) {
    typoIssues.push('Colocar pontuação final (. ! ?).');
  }
  if (/\s{2,}/.test(trimmedAnswer)) {
    typoIssues.push('Evitar espaços duplos entre palavras.');
  }

  const rawWords = trimmedAnswer
    .split(/\s+/)
    .map((w) => w.replace(/[.,!?;:()"']/g, '').toLowerCase())
    .filter(Boolean);

  if (Array.isArray(parsed?.spellingErrors)) {
    for (const errItem of parsed.spellingErrors) {
      const wrong = String(errItem?.wrong || '').replace(/[.,!?;:()"']/g, '').trim();
      const correct = String(errItem?.correct || '').replace(/[.,!?;:()"']/g, '').trim();
      if (
        wrong &&
        correct &&
        wrong.toLowerCase() !== correct.toLowerCase() &&
        rawWords.includes(wrong.toLowerCase())
      ) {
        typoIssues.push(`Grafia/acento em "${wrong}" -> "${correct}".`);
        wrongTokens.push(wrong);
      }
    }
  }

  return {
    contentScore: typeof parsed?.contentScore === 'number' ? parsed.contentScore : 0.7,
    typoIssues,
    wrongTokens,
    feedbackMessage: String(parsed?.feedbackMessage || ''),
  };
}

export async function gradeEssayDirect(
  apiKey: string,
  payload: GradeEssayPayload,
  signal?: AbortSignal,
): Promise<GradeEssayResult> {
  const parsed = await callGeminiDirect({
    apiKey,
    model: FALLBACK_MODEL,
    parts: [{ text: buildGradeEssayPrompt(payload) }],
    responseSchema: GRADE_ESSAY_SCHEMA,
    thinkingLevel: 'MINIMAL',
    signal,
  });
  return normalizeGradeEssayResponse(parsed, payload.userAnswer);
}
