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
import {
  generateStudyPackDirect,
  getStoredGeminiApiKey,
  gradeEssayDirect,
} from './geminiDirect';
import { backendHeaders, backendUrl, isBackendConfigured } from './backendConfig';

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
    version: '1.1',
    description:
      'Lê imagens, DOCX, PDF e TXT; comprime fotos e extrai o texto de PDFs grandes no navegador.',
  },
  {
    id: 'quizGenerator',
    name: 'Gerador Pedagógico',
    version: '1.5',
    description:
      'Identifica a matéria e cria 10 questões (MC + dissertativas configuráveis) + 10 flashcards via Gemini (servidor ou modo direto com a chave salva neste aparelho).',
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

// --- Envio enxuto: evita HTTP 413 no proxy do AI Studio --------------------
// O servidor aceita JSON de até 25 MB, mas o proxy do AI Studio corta bem
// antes disso. Por isso o app reduz o anexo no navegador antes de enviar:
// fotos são comprimidas, PDFs grandes viram texto extraído e, antes de cada
// envio, o tamanho do corpo é estimado e o base64 excedente é cortado.
const MAX_IMAGE_LONGEST_SIDE_PX = 1600;
const JPEG_QUALITY = 0.82;
const PDF_TEXT_EXTRACTION_BASE64_THRESHOLD = 1_500_000; // ~1,5 MB de base64
const MAX_STUDY_PACK_PAYLOAD_BYTES = 4 * 1024 * 1024; // ~4 MB
const MIN_USEFUL_EXTRACTED_TEXT_CHARS = 40;

function readBlobAsDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Falha ao carregar imagem.'));
    };
    img.src = url;
  });
}

// Comprime a foto no navegador: reduz o maior lado para 1600 px e re-codifica
// como JPEG 0.82. Devolve null quando não dá para comprimir (o original é
// mantido). Uma foto de 12 MP do celular cai para bem menos de 1 MB.
async function compressImageFile(file: File): Promise<{ blob: Blob; dataUrl: string } | null> {
  try {
    const img = await loadImageElement(file);
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    if (longest <= 0) return null;
    const scale = longest > MAX_IMAGE_LONGEST_SIDE_PX ? MAX_IMAGE_LONGEST_SIDE_PX / longest : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
    );
    if (!blob) return null;
    return { blob, dataUrl: await readBlobAsDataURL(blob) };
  } catch (err) {
    console.warn('Aviso compressão de imagem:', err);
    return null;
  }
}

// Extrai o texto de um PDF no navegador (pdf.js, carregado sob demanda).
// Devolve '' quando o PDF não tem camada de texto (ex.: escaneado) ou falha.
async function extractTextFromPdf(arrayBuffer: ArrayBuffer): Promise<string> {
  try {
    const pdfjs = await import('pdfjs-dist');
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const pages: string[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
    }
    await loadingTask.destroy();
    return sanitizeReadableText(pages.join('\n'));
  } catch (err) {
    console.warn('Aviso extração de PDF:', err);
    return '';
  }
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

    // Fotos: comprime no navegador antes de codificar (evita HTTP 413).
    // GIF animado e SVG não são comprimidos para não perder animação/vetor.
    const isCompressibleImage =
      isImage && !/\.gif$/i.test(lowerName) && file.type !== 'image/svg+xml';
    let effectiveFile: File | Blob = file;
    let effectiveMimeType = file.type;
    let effectiveSize = file.size;
    if (isCompressibleImage) {
      const compressed = await compressImageFile(file);
      if (compressed && compressed.blob.size < file.size) {
        effectiveFile = compressed.blob;
        effectiveMimeType = 'image/jpeg';
        effectiveSize = compressed.blob.size;
      }
    }

    const dataUrl = await readFileAsDataURL(effectiveFile);
    let base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
    let extractedText = '';

    if (isTextLike) {
      extractedText = sanitizeReadableText(await readFileAsText(file));
    } else if (isDocx) {
      extractedText = sanitizeReadableText(await extractTextFromDocx(await readFileAsArrayBuffer(file)));
    } else if (isPdf && base64Data.length > PDF_TEXT_EXTRACTION_BASE64_THRESHOLD) {
      // PDF grande: extrai o texto no navegador e dispensa o base64, que
      // estouraria o limite do proxy. Se não houver texto (ex.: escaneado),
      // mantém o base64 e a guarda de envio decide o que fazer.
      const pdfText = await extractTextFromPdf(await readFileAsArrayBuffer(file));
      if (pdfText.trim().length >= MIN_USEFUL_EXTRACTED_TEXT_CHARS) {
        extractedText = pdfText;
        base64Data = '';
      }
    }
    // PDFs pequenos e imagens são enviados diretamente via inlineData para
    // leitura nativa pelo Gemini.

    combinedHints += `\n${file.name}\n${extractedText}`;

    newAttachments.push({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      size: effectiveSize,
      mimeType:
        effectiveMimeType || (isPdf ? 'application/pdf' : isImage ? 'image/png' : 'text/plain'),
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
}): Promise<{
  pack: StudyPack | null;
  source: 'gemini' | 'local';
  fallbackReason: string;
  notice?: string;
}> {
  const mode = params.mode || 'full';
  const mcCount = Math.max(0, Math.min(10, Math.round(params.mcCount ?? 7)));
  const cleanText = sanitizeReadableText(params.text || '').trim();
  const hasVisualOrPdfAttachments = params.attachments.some(
    (a) => a.category === 'image' || a.mimeType === 'application/pdf' || a.name.toLowerCase().endsWith('.pdf'),
  );

  // Texto efetivo: o texto colado mais o texto extraído dos anexos cujo
  // base64 for cortado pela guarda de tamanho, para a IA não perder o
  // conteúdo mesmo que o usuário tenha apagado o texto da tela.
  let effectiveText = cleanText;
  const payloadAttachments = params.attachments.map((a) => ({
    name: a.name,
    mimeType: a.mimeType,
    base64Data: a.base64Data,
    category: a.category,
    extractedText: a.extractedText || '',
  }));

  const buildPayload = () => ({
    text: effectiveText,
    attachments: payloadAttachments.map(({ mimeType, base64Data, category }) => ({
      mimeType,
      base64Data,
      category,
    })),
    student: params.student,
    systemInstruction: params.systemInstruction,
    model: params.model,
    mode,
    mcCount,
    avoidTopics: params.avoidTopics || [],
  });

  // Guarda de tamanho: nunca envia uma requisição que certamente voltaria
  // HTTP 413. Corta o base64 dos maiores anexos primeiro, mantendo o texto
  // extraído deles, e avisa o usuário em português.
  let notice = '';
  let body = JSON.stringify(buildPayload());
  if (body.length > MAX_STUDY_PACK_PAYLOAD_BYTES) {
    const withBase64 = payloadAttachments
      .filter((a) => a.base64Data)
      .sort((x, y) => y.base64Data.length - x.base64Data.length);
    const sentAsTextOnly: string[] = [];
    const droppedWithoutText: string[] = [];
    for (const att of withBase64) {
      if (body.length <= MAX_STUDY_PACK_PAYLOAD_BYTES) break;
      if (att.extractedText.trim()) {
        effectiveText += `\n[Arquivo: ${att.name}]\n${att.extractedText.trim()}`;
        sentAsTextOnly.push(att.name);
      } else {
        droppedWithoutText.push(att.name);
      }
      att.base64Data = '';
      body = JSON.stringify(buildPayload());
    }
    const notes: string[] = [];
    if (sentAsTextOnly.length > 0) {
      notes.push(`${sentAsTextOnly.map((n) => `"${n}"`).join(', ')} enviado(s) só como texto extraído`);
    }
    if (droppedWithoutText.length > 0) {
      notes.push(
        `${droppedWithoutText.map((n) => `"${n}"`).join(', ')} não enviado(s) — grande(s) demais e sem texto extraído`,
      );
    }
    notice = `Para não estourar o limite de envio: ${notes.join('; ')}. Comprima o arquivo ou cole o texto dele diretamente.`;
  }

  const hasUsableText = effectiveText.trim().length >= MIN_USEFUL_EXTRACTED_TEXT_CHARS;
  const hasInlineData = payloadAttachments.some((a) => a.base64Data);
  if (!hasUsableText && !hasInlineData) {
    return {
      pack: null,
      source: 'local',
      fallbackReason:
        notice ||
        'Não foi possível ler o anexo pela IA (arquivo grande demais para enviar). Comprima o arquivo ou cole o texto dele diretamente.',
    };
  }
  if (body.length > MAX_STUDY_PACK_PAYLOAD_BYTES) {
    return {
      pack: null,
      source: 'local',
      fallbackReason:
        'O material é grande demais para enviar à IA. Cole um trecho menor do texto ou divida o material em partes.',
    };
  }

  // Caminhos até o Gemini, nesta ordem:
  // 1) Modo direto — chave salva neste aparelho (Painel do Agente).
  // 2) Backend hospedado do PaiTutor (worker/), quando configurado em
  //    backendConfig.ts — é o padrão para quem não tem chave própria.
  // 3) Servidor da aplicação (/api/gemini/study-pack) — caminho do AI Studio.
  // Tenta um por um; o erro mostrado é o do primeiro caminho tentado.
  const directApiKey = getStoredGeminiApiKey();
  let firstError = '';

  if (directApiKey) {
    try {
      const pack = await generateStudyPackDirect(directApiKey, buildPayload());
      return {
        pack,
        source: 'gemini',
        fallbackReason: '',
        notice: notice || undefined,
      };
    } catch (err) {
      firstError = err instanceof Error ? err.message : 'Falha ao falar direto com o Gemini.';
      console.warn('Modo direto Gemini falhou, tentando os próximos caminhos:', err);
    }
  }

  const endpoints: Array<{ url: string; headers: Record<string, string> }> = [];
  if (isBackendConfigured()) {
    endpoints.push({
      url: backendUrl('/api/gemini/study-pack'),
      headers: { 'Content-Type': 'application/json', ...backendHeaders() },
    });
  }
  endpoints.push({
    url: '/api/gemini/study-pack',
    headers: { 'Content-Type': 'application/json' },
  });

  let reason = firstError;
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint.url, {
        method: 'POST',
        headers: endpoint.headers,
        body,
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok && data?.pack) {
        return {
          pack: data.pack as StudyPack,
          source: 'gemini',
          fallbackReason: '',
          notice: notice || undefined,
        };
      }
      if (!reason) {
        reason =
          data?.message ||
          (response.status === 405 || response.status === 404
            ? 'Este endereço não tem servidor do PaiTutor. Abra o Painel do Agente e salve sua chave Gemini para ativar o modo direto neste aparelho.'
            : `Erro HTTP ${response.status}`);
      }
    } catch (err) {
      if (!reason) {
        reason = err instanceof Error ? err.message : 'Falha de conexão com o servidor.';
      }
    }
  }

  if (hasVisualOrPdfAttachments && !hasUsableText) {
    return {
      pack: null,
      source: 'local',
      fallbackReason: `Não foi possível ler o anexo pela IA (${reason}). Verifique a conexão ou tente novamente.`,
    };
  }

  return {
    pack: buildFallbackStudyPack(effectiveText, params.student.subject, mcCount),
    source: 'local',
    fallbackReason: reason,
    notice: notice || undefined,
  };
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
    const gradePayload = {
      question: params.questionObj.question,
      expectedAnswer: params.questionObj.expectedAnswer,
      userAnswer: params.userAnswer,
      student: params.student,
      systemInstruction: params.systemInstruction,
      model: params.model,
    };
    // Ordem: chave salva neste aparelho (modo direto), backend hospedado
    // quando configurado, e por fim o servidor da aplicação (AI Studio).
    const directApiKey = getStoredGeminiApiKey();
    let ai: {
      contentScore?: number;
      typoIssues?: string[];
      wrongTokens?: string[];
      feedbackMessage?: string;
    } | null = null;
    if (directApiKey) {
      ai = await gradeEssayDirect(directApiKey, gradePayload, controller.signal);
    } else {
      const url = isBackendConfigured()
        ? backendUrl('/api/gemini/grade-essay')
        : '/api/gemini/grade-essay';
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...backendHeaders() },
        signal: controller.signal,
        body: JSON.stringify(gradePayload),
      });
      if (response.ok) {
        ai = await response.json();
      }
    }

    if (ai) {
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
