import {
  generateStudyPackWithKey,
  gradeEssayWithKey,
  type GradeEssayPayload,
  type GradeEssayResult,
  type StudyPackPayload,
} from './geminiCore';
import type { StudyPack } from '../types';

export type {
  DirectAttachment,
  GradeEssayPayload,
  GradeEssayResult,
  StudyPackPayload,
} from './geminiCore';

// --- Modo direto (GitHub Pages) --------------------------------------------
// O GitHub Pages hospeda só a parte visual do PaiTutor: não há servidor
// /api para receber os anexos (o POST volta HTTP 405). Neste modo, o
// navegador chama a API do Gemini diretamente, usando a chave que o
// responsável salvou NESTE aparelho (localStorage). A chave nunca entra no
// repositório nem é enviada para outro lugar além da API do Gemini.
// Recomendação: restringir a chave ao domínio do site
// (ex.: caiquecalazans.github.io) no Google Cloud / AI Studio.

export const GEMINI_API_KEY_STORAGE_KEY = 'paitutor_gemini_api_key';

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

export function generateStudyPackDirect(
  apiKey: string,
  payload: StudyPackPayload,
): Promise<StudyPack> {
  return generateStudyPackWithKey(apiKey, payload);
}

export function gradeEssayDirect(
  apiKey: string,
  payload: GradeEssayPayload,
  signal?: AbortSignal,
): Promise<GradeEssayResult> {
  return gradeEssayWithKey(apiKey, payload, signal);
}
