import type { DetectedMetadata } from '../types';

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function readFileAsDataURL(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
    reader.readAsDataURL(file);
  });
}

export function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('Falha ao ler bytes.'));
    reader.readAsArrayBuffer(file);
  });
}

export async function readFileAsText(file: File): Promise<string> {
  const buffer = await readFileAsArrayBuffer(file);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

export function repairCommonMojibake(text: string): string {
  return (text || '')
    .replace(/\uFEFF/g, '')
    .replace(/[\u200B-\u200D\u00AD]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/Ã¡/g, 'á')
    .replace(/Ã /g, 'à')
    .replace(/Ã¢/g, 'â')
    .replace(/Ã£/g, 'ã')
    .replace(/Ã©/g, 'é')
    .replace(/Ãª/g, 'ê')
    .replace(/Ã­/g, 'í')
    .replace(/Ã³/g, 'ó')
    .replace(/Ã´/g, 'ô')
    .replace(/Ãµ/g, 'õ')
    .replace(/Ãº/g, 'ú')
    .replace(/Ã§/g, 'ç')
    .replace(/Ã‰/g, 'É')
    .replace(/Ã“/g, 'Ó')
    .replace(/Ã‡/g, 'Ç')
    .replace(/Ãƒ/g, 'Ã');
}

const MOJIBAKE_PATTERN = /[¢¾ýóÿÈÁû‹ü«¤´£¥§¶ÆØÞßðøþÐ×÷¬±µ¹²³¡¿¦¨¯¸\uFFFD]/;

export function isCleanPortugueseProse(text: string): boolean {
  const trimmed = (text || '').trim();
  if (trimmed.length < 2) return false;
  if (MOJIBAKE_PATTERN.test(trimmed)) return false;

  let validChars = 0;
  let letters = 0;
  for (const ch of trimmed) {
    if (/[a-zA-Z0-9\s.,!?;:\-–—()/"'%+*=áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇºª°]/.test(ch)) {
      validChars++;
    }
    if (/[a-zA-ZáàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(ch)) {
      letters++;
    }
  }
  const validRatio = validChars / trimmed.length;
  const letterRatio = letters / trimmed.length;
  return validRatio >= 0.92 && (letterRatio >= 0.3 || /^\d+([.,]\d+)?$/.test(trimmed));
}

export function sanitizeReadableText(rawText: string): string {
  const repaired = repairCommonMojibake(rawText || '');
  return repaired
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ')
    .split(/\r?\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0 && isCleanPortugueseProse(line))
    .join('\n');
}

export async function extractTextFromDocx(arrayBuffer: ArrayBuffer): Promise<string> {
  try {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const decoder = new TextDecoder('utf-8');
    let eocdOffset = -1;

    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }

    if (eocdOffset !== -1) {
      const totalEntries = view.getUint16(eocdOffset + 10, true);
      let cdOffset = view.getUint32(eocdOffset + 16, true);

      for (let e = 0; e < totalEntries && cdOffset + 46 <= bytes.length; e++) {
        if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
        const comp = view.getUint16(cdOffset + 10, true);
        const compSize = view.getUint32(cdOffset + 20, true);
        const nameLen = view.getUint16(cdOffset + 28, true);
        const extraLen = view.getUint16(cdOffset + 30, true);
        const commentLen = view.getUint16(cdOffset + 32, true);
        const localOffset = view.getUint32(cdOffset + 42, true);
        const entryName = decoder.decode(bytes.slice(cdOffset + 46, cdOffset + 46 + nameLen));

        if (entryName === 'word/document.xml' && localOffset + 30 <= bytes.length) {
          const lName = view.getUint16(localOffset + 26, true);
          const lExtra = view.getUint16(localOffset + 28, true);
          const slice = bytes.slice(
            localOffset + 30 + lName + lExtra,
            localOffset + 30 + lName + lExtra + compSize,
          );
          let xmlStr = '';
          if (comp === 0) {
            xmlStr = decoder.decode(slice);
          } else if (comp === 8 && typeof DecompressionStream !== 'undefined') {
            const ds = new DecompressionStream('deflate-raw');
            const writer = ds.writable.getWriter();
            await writer.write(slice);
            await writer.close();
            xmlStr = decoder.decode(await new Response(ds.readable).arrayBuffer());
          }
          if (xmlStr) {
            const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
            const lines = Array.from(doc.getElementsByTagName('w:p'))
              .map((p) =>
                Array.from(p.getElementsByTagName('w:t'))
                  .map((t) => t.textContent || '')
                  .join(''),
              )
              .filter((line) => line.trim().length > 0);
            if (lines.length > 0) return sanitizeReadableText(lines.join('\n'));
          }
        }
        cdOffset += 46 + nameLen + extraLen + commentLen;
      }
    }
  } catch (err) {
    console.warn('Aviso DOCX:', err);
  }
  return '';
}

export function detectMetadataLocallyFromHints(rawText: string): DetectedMetadata {
  const text = rawText || '';
  const meta: DetectedMetadata = { studentName: '', grade: '', subject: '' };

  const knownStudents = ['Sarah', 'Érica', 'Elisa', 'Isaac'];
  for (const known of knownStudents) {
    if (new RegExp(`\\b${known}\\b`, 'i').test(text)) {
      meta.studentName = known;
      break;
    }
  }

  if (!meta.studentName) {
    const nameMatch = text.match(
      /(?:aluno(?:a)?|nome|estudante)\s*[:\-]\s*([A-ZÀ-Ú][a-zà-ú]+(?:\s+[A-ZÀ-Ú][a-zà-ú]+){0,3})/i,
    );
    if (nameMatch) meta.studentName = nameMatch[1].trim();
  }

  const gradeMatch = text.match(/(\d+\s*[º°o]?\s*(?:ano|série)|ensino\s+fundamental\s*[i12]*)/i);
  if (gradeMatch) meta.grade = gradeMatch[1].trim();

  const subjects = [
    'Português',
    'Língua Portuguesa',
    'Matemática',
    'Ciências',
    'História',
    'Geografia',
    'Inglês',
    'Artes',
    'Educação Física',
    'Biologia',
    'Física',
    'Química',
  ];
  for (const subj of subjects) {
    if (new RegExp(`\\b${subj}\\b`, 'i').test(text)) {
      meta.subject = subj;
      break;
    }
  }
  return meta;
}
