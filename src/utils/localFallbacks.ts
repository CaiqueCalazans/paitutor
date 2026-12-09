import type { EssayQuestion, StudyPack, StudyQuestion } from '../types';
import { detectMetadataLocallyFromHints, sanitizeReadableText } from './fileParsers';

export const CELEBRATION_MESSAGES = [
  'Mandou super bem! Continue assim!',
  'Acertou em cheio! Você está voando!',
  'Brilhante! Mais pontos garantidos!',
  'Show de bola! Que raciocínio incrível!',
  'Excelente! Você dominou essa!',
];

function secureRandomIndex(maxExclusive: number): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandomIndex(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateBalancedCorrectSlots(count: number): number[] {
  const slots: number[] = [];
  while (slots.length < count) {
    slots.push(...shuffleArray([0, 1, 2, 3]));
  }
  const result = shuffleArray(slots.slice(0, count));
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

export function placeOptionAtBalancedSlot(
  options: string[],
  currentCorrectIndex: number,
  targetSlot: number,
): { options: string[]; correctIndex: number } {
  const safeCorrect = currentCorrectIndex >= 0 && currentCorrectIndex < options.length ? currentCorrectIndex : 0;
  const correctText = options[safeCorrect];
  const wrongOptions = shuffleArray(options.filter((_, idx) => idx !== safeCorrect));
  const result = new Array<string>(options.length);
  let wrongCursor = 0;
  for (let i = 0; i < options.length; i++) {
    if (i === targetSlot) {
      result[i] = correctText;
    } else {
      result[i] = wrongOptions[wrongCursor++] ?? `Alternativa ${i + 1}`;
    }
  }
  return { options: result, correctIndex: targetSlot };
}

export function shuffleAlternatives(
  options: string[],
  correctIndex: number,
): { options: string[]; correctIndex: number } {
  return placeOptionAtBalancedSlot(options, correctIndex, secureRandomIndex(options.length));
}

export function normalizeText(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface LocalEssayEvaluation {
  baseScore: number;
  typoIssues: string[];
  wrongTokens: string[];
  aiFeedback: string;
  source: 'local' | 'gemini';
}

export function evaluateEssayLocally(
  userAnswer: string,
  questionObj: EssayQuestion,
): LocalEssayEvaluation {
  const raw = (userAnswer || '').trim();
  const normUser = normalizeText(raw);
  const userWords = normUser.split(' ').filter((w) => w.length > 2);
  const expected = questionObj.expectedAnswer || '';
  const keywords =
    questionObj.keywords && questionObj.keywords.length > 0
      ? questionObj.keywords.map((k) => normalizeText(k)).filter(Boolean)
      : normalizeText(expected)
          .split(' ')
          .filter((w) => w.length > 3)
          .slice(0, 6);

  let matched = 0;
  for (const kw of keywords) {
    const stem = kw.length >= 5 ? kw.slice(0, 5) : kw;
    if (normUser.includes(kw) || userWords.some((uw) => uw.startsWith(stem))) {
      matched++;
    }
  }
  const ratio = keywords.length > 0 ? matched / keywords.length : normUser.length >= 12 ? 1 : 0;

  let baseScore = 0;
  if (ratio >= 0.4 || matched >= 2 || (matched >= 1 && normUser.length >= 18) || normUser.length >= 30) {
    baseScore = 1.0;
  } else if (ratio >= 0.2 || matched >= 1 || normUser.length >= 14) {
    baseScore = 0.7;
  } else if (normUser.length >= 6) {
    baseScore = 0.4;
  }

  const typoIssues: string[] = [];
  const wrongTokens: string[] = [];

  if (raw.length > 0 && raw[0] !== raw[0].toUpperCase() && /[a-zà-ú]/.test(raw[0])) {
    typoIssues.push('iniciar a frase com letra maiúscula');
  }
  if (raw.length > 0 && !/[.!?]$/.test(raw)) {
    typoIssues.push('colocar pontuação final (. ! ?)');
  }
  if (/\s{2,}/.test(raw)) {
    typoIssues.push('evitar espaços duplos entre palavras');
  }

  const accentDictionary: Record<string, string> = {
    nao: 'não',
    sao: 'são',
    estao: 'estão',
    entao: 'então',
    tambem: 'também',
    ate: 'até',
    voce: 'você',
    voces: 'vocês',
    agua: 'água',
    arvore: 'árvore',
    oxigenio: 'oxigênio',
    carbonico: 'carbônico',
    fotossintese: 'fotossíntese',
    historia: 'história',
    ciencias: 'ciências',
    portugues: 'português',
    matematica: 'matemática',
    numero: 'número',
    numeros: 'números',
    ecologico: 'ecológico',
    saude: 'saúde',
    celula: 'célula',
    celulas: 'células',
    pais: 'país',
    paises: 'países',
    exercicio: 'exercício',
    questao: 'questão',
  };

  for (const word of raw.split(/\s+/)) {
    const cleanLower = word.toLowerCase().replace(/[.,!?;:()"']/g, '');
    if (accentDictionary[cleanLower] && cleanLower !== accentDictionary[cleanLower]) {
      typoIssues.push(`acentuação em "${cleanLower}" -> "${accentDictionary[cleanLower]}"`);
      wrongTokens.push(cleanLower);
    }
  }

  return { baseScore, typoIssues, wrongTokens, aiFeedback: '', source: 'local' };
}

export function buildFallbackStudyPack(
  sourceText: string,
  subjectInput: string,
  mcCountInput = 7,
): StudyPack {
  const mcCount = Math.max(0, Math.min(10, Math.round(mcCountInput)));
  const essayCount = 10 - mcCount;
  const subject = (subjectInput || '').trim() || 'Ciências e Conhecimentos Gerais';
  const sanitized = sanitizeReadableText(sourceText || '');
  const cleanLines = sanitized
    .split(/\r?\n+/)
    .map((l) => l.replace(/^\[Arquivo:.*?\]$/, '').trim())
    .filter((l) => l.length > 18);

  const topicSummary =
    cleanLines.slice(0, 8).join(' ') ||
    'Os seres vivos precisam de água, ar, luz solar e nutrientes para crescer e se desenvolver. As plantas produzem seu próprio alimento através da fotossíntese, absorvendo gás carbônico e liberando oxigênio. Já os animais precisam se alimentar de plantas ou de outros seres vivos.';

  const sentences = topicSummary
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);
  const baseFacts =
    sentences.length >= 4
      ? sentences
      : [
          'As plantas realizam a fotossíntese usando luz solar, água e gás carbônico',
          'Durante a fotossíntese, as plantas liberam oxigênio essencial para a respiração',
          'A água é indispensável para hidratar as células e transportar nutrientes no organismo',
          'Os animais dependem de outros seres vivos ou plantas para obter energia',
        ];

  const factAt = (i: number) => baseFacts[i % baseFacts.length];

  const mcTemplates = [
    {
      q: `De acordo com o conteúdo de ${subject}, qual afirmação está correta?`,
      opts: [
        factAt(0),
        'Os seres vivos não precisam de água nem energia para sobreviver',
        'Nenhum fator do ambiente influencia o que foi estudado',
        'Todos os fenômenos acontecem sem causa ou explicação',
      ],
      correct: 0,
      hint: 'Releia a ideia principal do assunto.',
      exp: `Correto! O conteúdo afirma: "${factAt(0)}".`,
    },
    {
      q: `Sobre o tema estudado em ${subject}, assinale a alternativa verdadeira:`,
      opts: [
        'Nada do que está no material tem relação com a realidade',
        factAt(1),
        'O processo descrito ocorre sempre ao contrário',
        'Apenas objetos sem vida participam desse fenômeno',
      ],
      correct: 1,
      hint: 'Lembre-se do segundo ponto importante da matéria.',
      exp: `Muito bem! "${factAt(1)}".`,
    },
    {
      q: `Qual alternativa apresenta uma informação verdadeira sobre ${subject}?`,
      opts: [
        'Os conceitos apresentados se contradizem totalmente',
        'Não há nenhuma consequência ou efeito descrito no tema',
        factAt(2),
        'Esse assunto não existe na natureza nem na história',
      ],
      correct: 2,
      hint: 'Procure a frase fiel ao conteúdo da matéria.',
      exp: `Excelente! "${factAt(2)}".`,
    },
    {
      q: `Em relação ao assunto de ${subject}, o que podemos afirmar?`,
      opts: [
        'Todos os elementos funcionam isolados sem ligação entre si',
        'Nenhuma transformação acontece nesse processo',
        'Os acontecimentos descritos são impossíveis',
        factAt(3),
      ],
      correct: 3,
      hint: 'Compare cada alternativa com o que você aprendeu na matéria.',
      exp: `Acertou! "${factAt(3)}".`,
    },
    {
      q: `Qual dos fatos abaixo faz parte do conteúdo de ${subject}?`,
      opts: [
        factAt(4),
        'O tema afirma o oposto do que acontece na prática',
        'Não existe nenhuma relação de causa e efeito',
        'Nenhuma das ideias do texto se aplica ao mundo real',
      ],
      correct: 0,
      hint: 'Observe os detalhes explicados na matéria.',
      exp: `Isso mesmo! "${factAt(4)}".`,
    },
    {
      q: `Pensando no que você leu sobre ${subject}, qual frase é correta?`,
      opts: [
        'As características descritas nunca mudam nem interagem',
        factAt(5),
        'Esse fenômeno só acontece em histórias de ficção',
        'Não há importância alguma para o tema estudado',
      ],
      correct: 1,
      hint: 'Relembre os conceitos centrais da matéria.',
      exp: `Perfeito! "${factAt(5)}".`,
    },
    {
      q: `Qual conclusão combina com o conteúdo de ${subject}?`,
      opts: [
        'Os fatos estudados não têm relação entre si',
        'Apenas uma informação aleatória resume tudo',
        factAt(6),
        'Tudo o que foi explicado é falso',
      ],
      correct: 2,
      hint: 'Pense no sentido completo do conteúdo estudado.',
      exp: `Exato! "${factAt(6)}".`,
    },
  ];

  const selectedMcTemplates = Array.from({ length: mcCount }, (_, idx) => {
    const tpl = mcTemplates[idx % mcTemplates.length];
    return idx < mcTemplates.length
      ? tpl
      : {
          ...tpl,
          q: `Revisão ${idx + 1} de ${subject}: qual alternativa está correta?`,
        };
  });

  const balancedSlots = generateBalancedCorrectSlots(mcCount);
  const questions: StudyQuestion[] = selectedMcTemplates.map((item, idx) => {
    const placed = placeOptionAtBalancedSlot(item.opts, item.correct, balancedSlots[idx] ?? 0);
    return {
      id: idx + 1,
      type: 'mc',
      question: item.q,
      options: placed.options,
      correctIndex: placed.correctIndex,
      hint: item.hint,
      explanation: item.exp,
    };
  });

  const essaySeeds = [
    {
      q: `Explique com suas palavras qual é o conceito principal de ${subject} apresentado no material.`,
      exp: factAt(0),
      hint: 'Escreva uma frase simples contando a ideia principal do assunto.',
    },
    {
      q: `Cite um fato ou exemplo importante sobre ${subject} que aparece no conteúdo.`,
      exp: factAt(1),
      hint: 'Lembre-se de um detalhe real explicado na matéria.',
    },
    {
      q: `O que acontece como consequência de "${factAt(2).slice(0, 65)}"?`,
      exp: factAt(3),
      hint: 'Explique com palavras simples o resultado ou importância disso.',
    },
    {
      q: `Por que o ponto "${factAt(4).slice(0, 65)}" é importante em ${subject}?`,
      exp: factAt(4),
      hint: 'Conte com palavras simples o que você entendeu sobre essa ideia.',
    },
    {
      q: `Como você explicaria para um colega o que significa "${factAt(5).slice(0, 60)}"?`,
      exp: factAt(5),
      hint: 'Use exemplos do dia a dia para responder.',
    },
  ];

  Array.from({ length: essayCount }, (_, idx) => {
    const item = essaySeeds[idx % essaySeeds.length];
    const questionText =
      idx < essaySeeds.length
        ? item.q
        : `Em ${subject}, resuma com suas palavras a ideia sobre "${factAt(idx).slice(0, 60)}".`;
    const expected = idx < essaySeeds.length ? item.exp : factAt(idx);
    questions.push({
      id: mcCount + idx + 1,
      type: 'essay',
      question: questionText,
      expectedAnswer: expected,
      keywords: normalizeText(expected)
        .split(' ')
        .filter((w) => w.length > 4)
        .slice(0, 5),
      hint: item.hint,
      explanation: `Ideia esperada: ${expected}`,
    });
  });

  const flashcards = Array.from({ length: 10 }, (_, idx) => ({
    front: `Sobre ${subject}: o que significa o ponto #${idx + 1}?`,
    back: factAt(idx),
    tip: 'Tente explicar esse conceito com suas palavras antes de virar!',
  }));

  return {
    detectedMetadata: detectMetadataLocallyFromHints(sanitized),
    questions,
    flashcards,
  };
}
