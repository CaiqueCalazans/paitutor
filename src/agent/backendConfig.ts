// --- Backend hospedado do PaiTutor -----------------------------------------
// Quando o Worker (pasta worker/) estiver publicado, cole aqui o endereço
// dele, sem barra no final — ex.: 'https://paitutor-api.SEU-USUARIO.workers.dev'.
// Com o endereço preenchido, o site usa o backend por padrão e ninguém
// precisa de chave Gemini própria: a chave fica como segredo no servidor.
// Vazio = backend desligado (vale o modo direto com chave no aparelho e,
// no AI Studio, o servidor da aplicação).
export const PAITUTOR_BACKEND_URL = '';

export const ACCESS_CODE_STORAGE_KEY = 'paitutor_access_code';

export function isBackendConfigured(): boolean {
  return PAITUTOR_BACKEND_URL.trim().length > 0;
}

export function backendUrl(path: string): string {
  return `${PAITUTOR_BACKEND_URL.replace(/\/+$/, '')}${path}`;
}

// Código de acesso da família (opcional): só é pedido se o backend tiver o
// segredo ACCESS_CODE configurado. Fica salvo só neste aparelho, igual à
// chave do modo direto.
export function getStoredAccessCode(): string {
  try {
    return (localStorage.getItem(ACCESS_CODE_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setStoredAccessCode(code: string): void {
  try {
    const trimmed = code.trim();
    if (trimmed) {
      localStorage.setItem(ACCESS_CODE_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(ACCESS_CODE_STORAGE_KEY);
    }
  } catch {
    // localStorage indisponível: o código precisará ser digitado de novo.
  }
}

export function clearStoredAccessCode(): void {
  setStoredAccessCode('');
}

export function backendHeaders(): Record<string, string> {
  const code = getStoredAccessCode();
  return code ? { 'x-paitutor-access-code': code } : {};
}
