// Backend hospedado do PaiTutor (Cloudflare Worker).
//
// Guarda a chave Gemini como SEGREDO no servidor (GEMINI_API_KEY) para que
// outras pessoas usem o PaiTutor sem chave própria: o site do GitHub Pages
// chama este Worker, e o Worker chama o Gemini.
//
// Proteções já embutidas (a decisão família x público é só configuração):
// - CORS: só aceita chamadas dos endereços em ALLOWED_ORIGINS.
// - Código de acesso opcional: se o segredo ACCESS_CODE existir, exige o
//   cabeçalho x-paitutor-access-code igual a ele (modo família). Sem o
//   segredo, fica público com os limites abaixo.
// - Tamanho máximo de envio e limite de chamadas por IP (melhor esforço,
//   por instância do Worker) para proteger a cota da chave.
// - Modelos restritos aos dois que o app usa; anexos só imagem/PDF.
//
// A chave nunca aparece no código nem nas respostas. Veja worker/README.md.

import {
  GeminiApiError,
  generateStudyPackWithKey,
  gradeEssayWithKey,
  type GradeEssayPayload,
  type StudyPackPayload,
} from '../../src/agent/geminiCore';
import type { GeminiModelId } from '../../src/types';

export interface Env {
  GEMINI_API_KEY?: string;
  ACCESS_CODE?: string;
  ALLOWED_ORIGINS?: string;
}

const DEFAULT_ALLOWED_ORIGINS = [
  'https://caiquecalazans.github.io',
  'http://localhost:3000',
  'http://localhost:5173',
];
const ALLOWED_MODELS = new Set<string>(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
const MAX_BODY_BYTES = 6 * 1024 * 1024; // o app já limita o envio a ~4 MB
const RATE_LIMIT_MAX = 30; // chamadas por IP…
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // …por hora (melhor esforço)

const rateLimitHits = new Map<string, number[]>();

function allowedOrigins(env: Env): string[] {
  const configured = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
}

function corsHeaders(request: Request, env: Env): Record<string, string> | null {
  const origin = request.headers.get('Origin') || '';
  if (!allowedOrigins(env).includes(origin)) {
    return null;
  }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-paitutor-access-code',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  cors: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors },
  });
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const hits = (rateLimitHits.get(ip) || []).filter(
    (time) => now - time < RATE_LIMIT_WINDOW_MS,
  );
  if (hits.length >= RATE_LIMIT_MAX) {
    rateLimitHits.set(ip, hits);
    return false;
  }
  hits.push(now);
  rateLimitHits.set(ip, hits);
  return true;
}

function resolveModel(requested: unknown): GeminiModelId {
  return typeof requested === 'string' && ALLOWED_MODELS.has(requested)
    ? (requested as GeminiModelId)
    : 'gemini-4-hydrogen';
}

async function readJsonBody(request: Request): Promise<Record<string, any> | null> {
  const declaredLength = Number(request.headers.get('Content-Length') || '0');
  if (declaredLength > MAX_BODY_BYTES) {
    return null;
  }
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return null;
  }
  try {
    return JSON.parse(text) as Record<string, any>;
  } catch {
    return {};
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(request, env);
    if (!cors) {
      return new Response(JSON.stringify({ message: 'Origem não autorizada.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse(
        {
          ok: true,
          geminiConfigured: Boolean(env.GEMINI_API_KEY?.trim()),
          accessCodeRequired: Boolean(env.ACCESS_CODE?.trim()),
        },
        200,
        cors,
      );
    }

    const isStudyPack = url.pathname === '/api/gemini/study-pack';
    const isGradeEssay = url.pathname === '/api/gemini/grade-essay';
    if ((!isStudyPack && !isGradeEssay) || request.method !== 'POST') {
      return jsonResponse({ message: 'Rota não encontrada.' }, 404, cors);
    }

    if (!env.GEMINI_API_KEY?.trim()) {
      return jsonResponse(
        { message: 'Chave Gemini não configurada no backend do PaiTutor.' },
        503,
        cors,
      );
    }

    // Modo família: só exige código se o segredo ACCESS_CODE existir.
    const requiredCode = env.ACCESS_CODE?.trim();
    if (requiredCode) {
      const givenCode = (request.headers.get('x-paitutor-access-code') || '').trim();
      if (givenCode !== requiredCode) {
        return jsonResponse(
          {
            message:
              'Código de acesso inválido ou ausente. Abra o Painel do Agente e salve o código da família neste aparelho.',
          },
          401,
          cors,
        );
      }
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'sem-ip';
    if (!checkRateLimit(ip)) {
      return jsonResponse(
        { message: 'Muitas missões seguidas deste aparelho. Aguarde um pouco e tente de novo.' },
        429,
        cors,
      );
    }

    const body = await readJsonBody(request);
    if (body === null) {
      return jsonResponse(
        { message: 'Material grande demais para enviar. Comprima o arquivo ou divida em partes.' },
        413,
        cors,
      );
    }

    try {
      if (isStudyPack) {
        const mcCountRaw = Number(body.mcCount ?? 7);
        const payload: StudyPackPayload = {
          text: String(body.text || ''),
          attachments: Array.isArray(body.attachments)
            ? body.attachments.slice(0, 8).map((att: Record<string, unknown>) => ({
                mimeType: String(att?.mimeType || ''),
                base64Data: String(att?.base64Data || ''),
                category: String(att?.category || ''),
              }))
            : [],
          student: {
            name: String(body.student?.name || ''),
            grade: String(body.student?.grade || ''),
            subject: String(body.student?.subject || ''),
          },
          systemInstruction: String(body.systemInstruction || ''),
          model: resolveModel(body.model),
          mode:
            body.mode === 'flashcards_only' || body.mode === 'quiz_only' ? body.mode : 'full',
          mcCount: Number.isFinite(mcCountRaw)
            ? Math.max(0, Math.min(10, Math.round(mcCountRaw)))
            : 7,
          avoidTopics: Array.isArray(body.avoidTopics)
            ? body.avoidTopics.map(String).slice(0, 20)
            : [],
        };
        const pack = await generateStudyPackWithKey(env.GEMINI_API_KEY.trim(), payload);
        return jsonResponse({ pack, mode: payload.mode }, 200, cors);
      }

      const payload: GradeEssayPayload = {
        question: String(body.question || ''),
        expectedAnswer: String(body.expectedAnswer || ''),
        userAnswer: String(body.userAnswer || ''),
        student: {
          name: String(body.student?.name || ''),
          grade: String(body.student?.grade || ''),
          subject: String(body.student?.subject || ''),
        },
        systemInstruction: String(body.systemInstruction || ''),
        model: resolveModel(body.model),
      };
      if (!payload.userAnswer.trim()) {
        return jsonResponse({ message: 'Resposta do aluno está vazia.' }, 400, cors);
      }
      const grade = await gradeEssayWithKey(env.GEMINI_API_KEY.trim(), payload);
      return jsonResponse(grade, 200, cors);
    } catch (err) {
      const status = err instanceof GeminiApiError ? err.status : 500;
      const message =
        err instanceof Error ? err.message : 'Erro desconhecido ao falar com o Gemini.';
      return jsonResponse({ message }, status >= 400 && status < 600 ? status : 500, cors);
    }
  },
};
