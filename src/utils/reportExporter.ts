import type { AttachmentItem, QuizAnswer, ReportData, ReportDetailItem, ReportFormat, StudentProfile, StudyPack } from '../types';

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getFormattedDateSlug(dateObj = new Date()): string {
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  return `${day}-${month}-${year}`;
}

export function getFormattedTimeSlug(dateObj = new Date()): string {
  const hours = String(dateObj.getHours()).padStart(2, '0');
  const minutes = String(dateObj.getMinutes()).padStart(2, '0');
  return `${hours}h${minutes}`;
}

function slugifyStudentName(name?: string): string {
  const clean = String(name || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'Aluno';
}

function formatAnswerTimestamp(isoOrDate?: string): string {
  if (!isoOrDate) return 'Não respondida';
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return 'Não respondida';
  const d = parsed.toLocaleDateString('pt-BR');
  const t = parsed.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${d} às ${t}`;
}

export function resolveOutputExtension(
  preferredFormat: ReportFormat,
  attachments: AttachmentItem[],
): 'txt' | 'md' | 'doc' | 'html' {
  if (preferredFormat !== 'auto') return preferredFormat;
  if (attachments.length > 0) {
    const first = attachments[0];
    const lower = (first.name || '').toLowerCase();
    if (lower.endsWith('.md')) return 'md';
    if (lower.endsWith('.docx') || lower.endsWith('.doc')) return 'doc';
    if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
    if (lower.endsWith('.pdf') || first.category === 'image') return 'html';
  }
  return 'txt';
}

export function getRevisaQuizFilename(
  preferredFormat: ReportFormat,
  attachments: AttachmentItem[],
  studentName = '',
): string {
  const now = new Date();
  const ext = resolveOutputExtension(preferredFormat, attachments);
  const studentSlug = slugifyStudentName(studentName);
  return `RevisaQuiz-${studentSlug}-${getFormattedDateSlug(now)}-${getFormattedTimeSlug(now)}.${ext}`;
}

export function buildReportData(params: {
  student: StudentProfile;
  studyPack: StudyPack | null;
  answers: Array<QuizAnswer | null>;
  attachments: AttachmentItem[];
  preferredFormat: ReportFormat;
}): ReportData {
  const { student, studyPack, answers, attachments, preferredFormat } = params;
  const studentName = student.name.trim() || 'Não informado';
  const grade = student.grade.trim() || 'Não informado';
  const subject = student.subject.trim() || 'Estudo Geral';
  const now = new Date();
  const dateStr = now.toLocaleDateString('pt-BR');
  const timeStr = now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  let mcTotal = 0;
  let essayTotal = 0;
  const strengths: string[] = [];
  const improvements: string[] = [];
  const details: ReportDetailItem[] = [];

  if (studyPack) {
    studyPack.questions.forEach((q, idx) => {
      const ans = answers[idx];
      const pts = ans ? ans.score : 0;
      if (q.type === 'mc') mcTotal += pts;
      else essayTotal += pts;

      if (pts >= 0.9) {
        strengths.push(`Questão ${idx + 1}: ${q.question}`);
      } else {
        let reason = 'Revisar o conceito apresentado no material.';
        if (ans && ans.type === 'essay' && ans.typoIssues.length > 0) {
          reason = `Atenção à escrita (${ans.typoIssues.join(', ')}).`;
        }
        improvements.push(`Questão ${idx + 1}: ${q.question} — ${reason}`);
      }

      details.push({
        number: idx + 1,
        typeLabel: q.type === 'mc' ? 'Múltipla Escolha' : 'Dissertativa',
        question: q.question,
        score: pts,
        explanation: q.explanation,
        userAnswer:
          q.type === 'mc'
            ? ans && ans.type === 'mc'
              ? q.options[ans.selectedIndex]
              : 'Não respondida'
            : ans && ans.type === 'essay'
              ? ans.userText
              : 'Não respondida',
        correctAnswer: q.type === 'mc' ? q.options[q.correctIndex] : q.expectedAnswer,
        typoNotes: ans && ans.type === 'essay' ? ans.typoIssues : [],
        answeredAtStr: ans
          ? formatAnswerTimestamp(ans.answeredAt || now.toISOString())
          : 'Não respondida',
      });
    });
  } else {
    mcTotal = 6.0;
    essayTotal = 2.8;
    strengths.push('Arquivo de demonstração do PaiTutor.');
    improvements.push('Nenhum ponto pendente.');
  }

  const mcCount = studyPack
    ? studyPack.questions.filter((q) => q.type === 'mc').length
    : 7;
  const essayCount = studyPack
    ? studyPack.questions.filter((q) => q.type === 'essay').length
    : 3;

  const filename = getRevisaQuizFilename(preferredFormat, attachments, student.name);
  const ext = filename.split('.').pop() as 'txt' | 'md' | 'doc' | 'html';

  return {
    filename,
    ext,
    studentName,
    grade,
    subject,
    dateStr,
    timeStr,
    mcCount,
    essayCount,
    mcTotal: Number(mcTotal.toFixed(1)),
    essayTotal: Number(essayTotal.toFixed(1)),
    finalTotal: Number((mcTotal + essayTotal).toFixed(1)),
    strengths,
    improvements,
    details,
  };
}

export function formatReportContent(report: ReportData): string {
  const {
    studentName,
    grade,
    subject,
    dateStr,
    timeStr,
    mcCount,
    essayCount,
    mcTotal,
    essayTotal,
    finalTotal,
    strengths,
    improvements,
    details,
    ext,
  } = report;

  const maxTotalStr = (mcCount + essayCount).toFixed(1).replace('.', ',');
  const maxMcStr = mcCount.toFixed(1).replace('.', ',');
  const maxEssayStr = essayCount.toFixed(1).replace('.', ',');

  if (ext === 'md') {
    return [
      '# Relatório de Desempenho — PaiTutor',
      '',
      `- **Aluno(a):** ${studentName}`,
      `- **Ano Letivo:** ${grade}`,
      `- **Matéria:** ${subject}`,
      `- **Data / Hora:** ${dateStr} às ${timeStr}`,
      `- **Nota Final:** **${finalTotal.toFixed(1).replace('.', ',')} / ${maxTotalStr}** (MC: ${mcTotal.toFixed(1).replace('.', ',')} / ${maxMcStr} | Diss.: ${essayTotal.toFixed(1).replace('.', ',')} / ${maxEssayStr})`,
      '',
      '## Pontos Fortes',
      ...(strengths.length ? strengths.map((s) => `- ${s}`) : ['- Pratique para conquistar acertos!']),
      '',
      '## Pontos de Melhoria',
      ...(improvements.length ? improvements.map((i) => `- ${i}`) : ['- Excelente! Nenhum ponto crítico.']),
      '',
      '## Revisão Detalhada',
      ...details.map(
        (d) =>
          `### Questão ${d.number} (${d.typeLabel}) — ${d.score.toFixed(1).replace('.', ',')} pt\n- **Aluno(a):** ${studentName} | **Respondida em:** ${d.answeredAtStr}\n- **Pergunta:** ${d.question}\n- **Resposta:** ${d.userAnswer}\n- **Esperado:** ${d.correctAnswer}\n- **Explicação:** ${d.explanation}\n`,
      ),
    ].join('\n');
  }

  if (ext === 'html' || ext === 'doc') {
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8" /><title>RevisaQuiz — ${escapeHtml(studentName)} (${escapeHtml(dateStr)} ${escapeHtml(timeStr)})</title>
<style>body{font-family:Arial,sans-serif;color:#1e293b;max-width:820px;margin:28px auto;padding:0 18px;line-height:1.5}.header{background:#4f46e5;color:#fff;padding:20px 24px;border-radius:14px}.meta{font-size:12px;color:#475569;margin:4px 0 8px}.grid{display:table;width:100%;border-spacing:10px;margin:16px 0}.card{display:table-cell;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px}.q-item{border:1px solid #e2e8f0;border-radius:10px;padding:12px;margin-bottom:10px}</style></head>
<body><div class="header"><h1>PaiTutor — Relatório RevisaQuiz</h1><p>Aluno(a): <strong>${escapeHtml(studentName)}</strong> | Ano: ${escapeHtml(grade)} | Matéria: ${escapeHtml(subject)} | Data e hora: <strong>${escapeHtml(dateStr)} às ${escapeHtml(timeStr)}</strong></p></div>
<div class="grid"><div class="card"><strong>Nota Final:</strong> ${finalTotal.toFixed(1).replace('.', ',')} / ${maxTotalStr}</div><div class="card"><strong>Múltipla Escolha (${mcCount}):</strong> ${mcTotal.toFixed(1).replace('.', ',')} / ${maxMcStr}</div><div class="card"><strong>Dissertativas (${essayCount}):</strong> ${essayTotal.toFixed(1).replace('.', ',')} / ${maxEssayStr}</div></div>
<h2>Pontos Fortes</h2><ul>${(strengths.length ? strengths : ['Continue praticando!']).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
<h2>Pontos que Precisam de Melhoria</h2><ul>${(improvements.length ? improvements : ['Parabéns! Nenhum ponto crítico.']).map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>
<h2>Revisão Questão por Questão</h2>${details.map((d) => `<div class="q-item"><strong>Questão ${d.number} (${escapeHtml(d.typeLabel)}) — ${d.score.toFixed(1).replace('.', ',')} pt</strong><div class="meta">Aluno(a): <strong>${escapeHtml(studentName)}</strong> · Respondida em: ${escapeHtml(d.answeredAtStr)}</div><p>${escapeHtml(d.question)}</p><div><strong>Sua resposta:</strong> ${escapeHtml(d.userAnswer)}</div><div><strong>Esperado:</strong> ${escapeHtml(d.correctAnswer)}</div></div>`).join('')}</body></html>`;
  }

  return [
    '============================================================',
    `PAITUTOR — RELATÓRIO DE DESEMPENHO (${report.filename})`,
    '============================================================',
    `Aluno(a):         ${studentName}`,
    `Ano Letivo:       ${grade}`,
    `Matéria Estudada: ${subject}`,
    `Data / Hora:      ${dateStr} às ${timeStr}`,
    '------------------------------------------------------------',
    `NOTA FINAL:       ${finalTotal.toFixed(1).replace('.', ',')} / ${maxTotalStr}`,
    `Múltipla Escolha: ${mcTotal.toFixed(1).replace('.', ',')} / ${maxMcStr}`,
    `Dissertativas:    ${essayTotal.toFixed(1).replace('.', ',')} / ${maxEssayStr}`,
    '============================================================',
    '',
    'PONTOS FORTES:',
    ...(strengths.length ? strengths.map((s) => `  + ${s}`) : ['  * Continue praticando!']),
    '',
    'PONTOS DE MELHORIA:',
    ...(improvements.length ? improvements.map((i) => `  - ${i}`) : ['  * Excelente! Nenhum ponto crítico.']),
    '',
    'REVISÃO DETALHADA:',
    ...details.map(
      (d) =>
        `------------------------------------------------------------\nQuestão ${d.number} (${d.typeLabel}) — ${d.score.toFixed(1).replace('.', ',')} pt\nAluno(a): ${studentName} | Respondida em: ${d.answeredAtStr}\nPergunta: ${d.question}\nSua resposta: ${d.userAnswer}\nEsperado: ${d.correctAnswer}\nExplicação: ${d.explanation}`,
    ),
  ].join('\n');
}

export function getMimeForExtension(ext: string): string {
  if (ext === 'md') return 'text/markdown;charset=utf-8';
  if (ext === 'html') return 'text/html;charset=utf-8';
  if (ext === 'doc') return 'application/msword;charset=utf-8';
  return 'text/plain;charset=utf-8';
}

export function triggerBrowserFileDownload(filename: string, content: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function saveReportToLinkedDirectory(
  dirHandle: FileSystemDirectoryHandle | null,
  filename: string,
  content: string,
): Promise<boolean> {
  if (!dirHandle) return false;
  try {
    const handleWithPerms = dirHandle as FileSystemDirectoryHandle & {
      requestPermission?: (opts: { mode: string }) => Promise<PermissionState>;
    };
    if (typeof handleWithPerms.requestPermission === 'function') {
      const perm = await handleWithPerms.requestPermission({ mode: 'readwrite' });
      if (perm !== 'granted') return false;
    }
    const fh = await dirHandle.getFileHandle(filename, { create: true });
    const writable = await fh.createWritable();
    await writable.write(content);
    await writable.close();
    return true;
  } catch (err) {
    console.warn('Erro ao gravar na pasta:', err);
    return false;
  }
}
