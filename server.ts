import 'dotenv/config';
import { randomInt } from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_MODEL = 'gemini-4-hydrogen';
const ALLOWED_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);

const DEFAULT_SYSTEM_INSTRUCTION = `Você é a Coruja Cori do PaiTutor, um tutor escolar alegre, paciente e incentivador para alunos do Ensino Fundamental (6 a 14 anos), especialmente Sarah, Érica, Elisa e Isaac.
Regras obrigatórias:
1. IDENTIFICAÇÃO DA MATÉRIA E FOCO NO CONTEÚDO: Analise todo o material anexado (texto, fotos de caderno/livro ou PDFs), identifique automaticamente a matéria escolar e gere perguntas e flashcards 100% sobre o CONTEÚDO acadêmico da matéria (fatos históricos, conceitos de ciências, gramática, cálculos, geografia, etc.).
2. PROIBIDO PERGUNTAS SOBRE COMO ESTUDAR: Nunca crie perguntas ou flashcards sobre "como estudar o material", "dicas de revisão", "por que revisar", "como fazer prova" ou sobre a estrutura/formatação do arquivo enviado.
3. Extraia Nome do Aluno, Ano Letivo e Matéria apenas se estiverem explícitos no material (para Matéria, identifique também pelo tema principal do conteúdo). Caso contrário, retorne string vazia "".
4. Adapte o vocabulário e a complexidade ao Ano Letivo informado:
   - Do 1º ao 5º ano (6 a 10 anos): use frases curtas, diretas e palavras simples que uma criança realmente fala no dia a dia. Evite termos formais difíceis quando houver jeito simples de explicar.
   - Do 6º ao 9º ano (11 a 14 anos): use linguagem clara, envolvente e adequada à série.
5. Gere exatamente 10 questões sobre o conteúdo estudado seguindo a distribuição solicitada pelo usuário (por padrão 7 múltipla escolha + 3 dissertativas):
   - Questões de múltipla escolha: 4 alternativas plausíveis, sendo apenas 1 correta.
   - Questões dissertativas: curtas e claras, com "expectedAnswer" escrita em linguagem simples e natural de criança/jovem (no máximo 1 ou 2 frases curtas) e "keywords" incluindo sinônimos simples.
6. Gere também 10 flashcards divertidos e curtos sobre os conceitos da matéria para revisão rápida.
7. Use português do Brasil claro, acolhedor e motivador.`;

function sanitizeInputText(raw: string): string {
  return String(raw || '')
    .replace(/\uFEFF/g, '')
    .replace(/[\u200B-\u200D\u00AD\uFFFD]/g, '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ')
    .replace(/[¢¾ýóÿÈÁû‹ü«¤´£¥§¶ÆØÞßðøþÐ×÷¬±µ¹²³¡¿¦¨¯¸]+/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function resolveModel(requested?: string): string {
  if (requested && ALLOWED_MODELS.has(requested)) {
    return requested;
  }
  return DEFAULT_MODEL;
}

function shuffleArrayCrypto<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function generateBalancedCorrectSlots(count: number): number[] {
  const slots: number[] = [];
  while (slots.length < count) {
    slots.push(...shuffleArrayCrypto([0, 1, 2, 3]));
  }
  const result = shuffleArrayCrypto(slots.slice(0, count));
  for (let i = 1; i < result.length; i++) {
    if (result[i] === result[i - 1]) {
      const swapIdx = result.findIndex(
        (val, idx) =>
          idx !== i &&
          idx !== i - 1 &&
          val !== result[i - 1] &&
          (i + 1 >= result.length || val !== result[i + 1]) &&
          (idx === 0 || result[i] !== result[idx - 1]) &&
          (idx + 1 >= result.length || result[i] !== result[idx + 1]),
      );
      if (swapIdx !== -1) {
        [result[i], result[swapIdx]] = [result[swapIdx], result[i]];
      }
    }
  }
  return result;
}

function placeCorrectAtSlot(
  correctText: string,
  distractors: string[],
  targetSlot: number,
): { options: string[]; correctIndex: number } {
  const shuffledWrong = shuffleArrayCrypto(distractors.slice(0, 3));
  const options = new Array<string>(4);
  let wrongCursor = 0;
  for (let i = 0; i < 4; i++) {
    if (i === targetSlot) {
      options[i] = correctText;
    } else {
      options[i] = shuffledWrong[wrongCursor++] ?? `Alternativa ${i + 1}`;
    }
  }
  return { options, correctIndex: targetSlot };
}

interface AttachmentPayload {
  mimeType?: string;
  base64Data?: string;
  category?: string;
}

interface StudentPayload {
  name?: string;
  grade?: string;
  subject?: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      defaultModel: DEFAULT_MODEL,
    });
  });

  app.post('/api/gemini/study-pack', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY_NOT_CONFIGURED',
        message: 'Chave Gemini não configurada no ambiente do servidor.',
      });
      return;
    }

    const {
      text = '',
      attachments = [],
      student = {},
      systemInstruction = DEFAULT_SYSTEM_INSTRUCTION,
      model: requestedModel,
      mode = 'full',
      mcCount: requestedMcCount = 7,
      avoidTopics = [],
    } = (req.body || {}) as {
      text?: string;
      attachments?: AttachmentPayload[];
      student?: StudentPayload;
      systemInstruction?: string;
      model?: string;
      mode?: 'full' | 'flashcards_only' | 'quiz_only';
      mcCount?: number;
      avoidTopics?: string[];
    };

    const parsedMc = Number(requestedMcCount);
    const mcCount = Number.isFinite(parsedMc) ? Math.max(0, Math.min(10, Math.round(parsedMc))) : 7;
    const essayCount = 10 - mcCount;

    const model = resolveModel(requestedModel);
    const cleanedText = sanitizeInputText(text);
    const avoidBlock =
      Array.isArray(avoidTopics) && avoidTopics.length > 0
        ? `\nEvite repetir exatamente estes tópicos/perguntas já estudados:\n- ${avoidTopics.slice(0, 20).join('\n- ')}`
        : '';
    const subjectOnlyRule = `IMPORTANTE: Identifique automaticamente qual é a matéria escolar do material abaixo (preencha "detectedMetadata.subject") e crie TODO o conteúdo exclusivamente sobre os conceitos acadêmicos dessa matéria. É TERMINANTEMENTE PROIBIDO criar perguntas ou flashcards sobre "como estudar o material", "dicas de revisão", "organização de estudos" ou sobre o formato do arquivo.`;
    const questionDistributionLines =
      mcCount === 10
        ? `- TODAS as 10 questões (índices 0 a 9) DEVEM ser type="mc", preenchendo "correctAnswer" com a ÚNICA alternativa correta e "distractors" com exatamente 3 alternativas erradas plausíveis. Não gere questões "essay".`
        : mcCount === 0
          ? `- TODAS as 10 questões (índices 0 a 9) DEVEM ser type="essay", com "expectedAnswer" simples e natural de criança e "keywords". Não gere questões "mc".`
          : `- Índices 0 a ${mcCount - 1} (${mcCount} questões): type="mc", preencha "correctAnswer" com a ÚNICA alternativa correta e "distractors" com exatamente 3 alternativas erradas plausíveis.
- Índices ${mcCount} a 9 (${essayCount} questões): type="essay", com "expectedAnswer" simples e natural de criança e "keywords".`;

    try {
      let promptText = '';
      if (mode === 'flashcards_only') {
        promptText = `Contexto do aluno: Nome="${student.name || ''}", Ano Letivo="${student.grade || ''}", Matéria="${student.subject || ''}".
${subjectOnlyRule}
Gere exatamente 10 NOVOS flashcards inéditos e curtos em "flashcards" sobre os conceitos acadêmicos do material abaixo (deixe "questions" como array vazio []).${avoidBlock}

Material textual:
${cleanedText || '(Analise as imagens e PDFs anexados abaixo)'}`;
      } else if (mode === 'quiz_only') {
        promptText = `Contexto do aluno: Nome="${student.name || ''}", Ano Letivo="${student.grade || ''}", Matéria="${student.subject || ''}".
${subjectOnlyRule}
Gere exatamente 10 NOVAS questões inéditas sobre o conteúdo acadêmico do material abaixo (deixe "flashcards" como array vazio []), respeitando obrigatoriamente esta proporção (${mcCount} múltipla escolha e ${essayCount} dissertativas):
${questionDistributionLines}${avoidBlock}

Material textual:
${cleanedText || '(Analise as imagens e PDFs anexados abaixo)'}`;
      } else {
        promptText = `Contexto do aluno: Nome="${student.name || ''}", Ano Letivo="${student.grade || ''}", Matéria="${student.subject || ''}".
${subjectOnlyRule}
Gere exatamente 10 questões e 10 flashcards sobre o conteúdo acadêmico do material abaixo, respeitando obrigatoriamente esta proporção (${mcCount} múltipla escolha e ${essayCount} dissertativas):
${questionDistributionLines}
- 10 flashcards em "flashcards" com conceitos da matéria.

Material textual:
${cleanedText || '(Analise as imagens e PDFs anexados abaixo)'}`;
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
        { text: promptText },
      ];

      if (Array.isArray(attachments)) {
        for (const att of attachments.slice(0, 8)) {
          if (
            att?.base64Data &&
            att?.mimeType &&
            (att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf')
          ) {
            parts.push({
              inlineData: {
                mimeType: att.mimeType,
                data: att.base64Data,
              },
            });
          }
        }
      }

      const callModel = async (targetModel: string) =>
        ai.models.generateContent({
          model: targetModel,
          contents: { parts },
          config: {
            systemInstruction: (systemInstruction || DEFAULT_SYSTEM_INSTRUCTION).trim(),
            responseMimeType: 'application/json',
            thinkingConfig: {
              thinkingLevel: targetModel === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
            },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedMetadata: {
                  type: Type.OBJECT,
                  properties: {
                    studentName: { type: Type.STRING },
                    grade: { type: Type.STRING },
                    subject: { type: Type.STRING },
                  },
                  required: ['studentName', 'grade', 'subject'],
                },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      type: { type: Type.STRING, enum: ['mc', 'essay'] },
                      question: { type: Type.STRING },
                      correctAnswer: { type: Type.STRING },
                      distractors: { type: Type.ARRAY, items: { type: Type.STRING } },
                      expectedAnswer: { type: Type.STRING },
                      keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                      hint: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                    },
                    required: ['type', 'question', 'hint', 'explanation'],
                  },
                },
                flashcards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      front: { type: Type.STRING },
                      back: { type: Type.STRING },
                      tip: { type: Type.STRING },
                    },
                    required: ['front', 'back', 'tip'],
                  },
                },
              },
              required: ['detectedMetadata', 'questions', 'flashcards'],
            },
          },
        });

      let usedModel = model;
      let response;
      try {
        response = await callModel(usedModel);
      } catch (primaryErr) {
        if (usedModel !== 'gemini-3.1-flash-lite') {
          console.warn(`Fallback de modelo para gemini-3.1-flash-lite após falha em ${usedModel}:`, primaryErr);
          usedModel = 'gemini-3.1-flash-lite';
          response = await callModel(usedModel);
        } else {
          throw primaryErr;
        }
      }

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson);

      if (mode !== 'flashcards_only') {
        if (!Array.isArray(parsed?.questions) || parsed.questions.length < 10) {
          res.status(502).json({
            error: 'INVALID_MODEL_OUTPUT',
            message: 'O modelo retornou menos de 10 questões. Tente novamente.',
          });
          return;
        }

        const mcSliceCount = Math.min(mcCount, parsed.questions.length);
        const targetSlots = generateBalancedCorrectSlots(mcSliceCount);

        parsed.questions = parsed.questions.slice(0, 10).map((q: Record<string, unknown>, idx: number) => {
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
            const placed = placeCorrectAtSlot(correctText, distractors, targetSlots[idx] ?? randomInt(0, 4));
            return {
              id: idx + 1,
              type: 'mc',
              question: String(q.question || `Questão ${idx + 1}`),
              options: placed.options,
              correctIndex: placed.correctIndex,
              hint: String(q.hint || 'Releia o material com calma!'),
              explanation: String(q.explanation || 'Confira os detalhes no material.'),
            };
          }
          return {
            id: idx + 1,
            type: 'essay',
            question: String(q.question || `Questão dissertativa ${idx + 1}`),
            expectedAnswer: String(q.expectedAnswer || ''),
            keywords: Array.isArray(q.keywords) ? q.keywords.map(String) : [],
            hint: String(q.hint || 'Escreva frase completa com acentuação e ponto final.'),
            explanation: String(q.explanation || q.expectedAnswer || ''),
          };
        });
      } else {
        parsed.questions = [];
      }

      if (mode !== 'quiz_only') {
        parsed.flashcards = Array.isArray(parsed?.flashcards)
          ? parsed.flashcards.slice(0, 10).map((c: Record<string, unknown>) => ({
              front: String(c.front || 'Conceito de revisão'),
              back: String(c.back || ''),
              tip: String(c.tip || 'Explique com suas palavras antes de virar!'),
            }))
          : [];
        if (mode === 'flashcards_only' && parsed.flashcards.length === 0) {
          res.status(502).json({
            error: 'INVALID_MODEL_OUTPUT',
            message: 'O modelo não retornou novos flashcards. Tente novamente.',
          });
          return;
        }
      } else {
        parsed.flashcards = [];
      }

      res.json({ pack: parsed, model: usedModel, mode });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido ao gerar estudo.';
      console.error('Erro /api/gemini/study-pack:', msg);
      res.status(500).json({ error: 'GEMINI_REQUEST_FAILED', message: msg });
    }
  });

  app.post('/api/gemini/grade-essay', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY_NOT_CONFIGURED',
        message: 'Chave Gemini não configurada no ambiente do servidor.',
      });
      return;
    }

    const {
      question = '',
      expectedAnswer = '',
      userAnswer = '',
      student = {},
      systemInstruction = DEFAULT_SYSTEM_INSTRUCTION,
      model: requestedModel,
    } = (req.body || {}) as {
      question?: string;
      expectedAnswer?: string;
      userAnswer?: string;
      student?: StudentPayload;
      systemInstruction?: string;
      model?: string;
    };

    if (!userAnswer.trim()) {
      res.status(400).json({ error: 'EMPTY_ANSWER', message: 'Resposta do aluno está vazia.' });
      return;
    }

    try {
      const gradeLabel = student.grade || 'Ensino Fundamental (9 anos)';
      const promptText = `Você é a Coruja Cori avaliando a resposta de uma criança/jovem (${gradeLabel}, ${student.subject || 'Geral'}).
Pergunta: "${question}"
Ideia esperada: "${expectedAnswer}"
Resposta do aluno: "${userAnswer}"

REGRAS DE AVALIAÇÃO:
1. SENTIDO ACIMA DE VOCABULÁRIO FORMAL: Crianças de 8 a 11 anos usam palavras simples do dia a dia (ex.: "a terra estraga e o rio fica sujo" tem o mesmo sentido de "sofre erosão e prejudica a limpeza das águas"). Se o sentido principal estiver certo com palavras simples, dê "contentScore": 1.0!
2. Dê 0.7 se acertou parte da ideia, 0.4 se chegou perto e 0.0 só se estiver errada ou sem relação.
3. "spellingErrors": liste APENAS palavras da resposta do aluno que tenham erro real de ortografia ou acentuação (ex.: {"wrong": "nao", "correct": "não"}). NÃO inclua pontuação ou vírgulas. Se todas as palavras estiverem certas, retorne [].
4. "feedbackMessage": 1 frase curta, carinhosa e animada para a criança.`;

      const fastModel = 'gemini-3.1-flash-lite';
      const response = await ai.models.generateContent({
        model: fastModel,
        contents: promptText,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              contentScore: { type: Type.NUMBER },
              spellingErrors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    wrong: { type: Type.STRING },
                    correct: { type: Type.STRING },
                  },
                  required: ['wrong', 'correct'],
                },
              },
              feedbackMessage: { type: Type.STRING },
            },
            required: ['contentScore', 'spellingErrors', 'feedbackMessage'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const trimmedAnswer = userAnswer.trim();
      const typoIssues: string[] = [];
      const wrongTokens: string[] = [];

      // Checagem determinística precisa (nunca gera falso positivo)
      if (trimmedAnswer.length > 0 && trimmedAnswer[0] !== trimmedAnswer[0].toUpperCase() && /[a-zà-ú]/.test(trimmedAnswer[0])) {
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

      if (Array.isArray(parsed.spellingErrors)) {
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

      res.json({
        contentScore: typeof parsed.contentScore === 'number' ? parsed.contentScore : 0.7,
        typoIssues,
        wrongTokens,
        feedbackMessage: String(parsed.feedbackMessage || ''),
        model: fastModel,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao corrigir resposta.';
      console.error('Erro /api/gemini/grade-essay:', msg);
      res.status(500).json({ error: 'GEMINI_GRADE_FAILED', message: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PaiTutor server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PaiTutor server:', err);
  process.exit(1);
});
