import { useState, type ClipboardEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Info,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import type { AttachmentItem, StatusFeedback, StudentProfile } from '../types';
import { formatFileSize } from '../utils/fileParsers';

const QUICK_STUDENTS = ['Sarah', 'Érica', 'Elisa', 'Isaac'];

interface StudySetupCardProps {
  student: StudentProfile;
  onChangeStudent: (next: StudentProfile) => void;
  autoDetectedFields: { name: boolean; grade: boolean; subject: boolean };
  attachments: AttachmentItem[];
  onFilesAdded: (files: File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onClearAttachments: () => void;
  studyText: string;
  onChangeStudyText: (text: string) => void;
  mcCount: number;
  onChangeMcCount: (count: number) => void;
  folderName: string | null;
  onPickFolder: () => void;
  previewFilename: string;
  status: StatusFeedback;
  isGenerating: boolean;
  onGenerate: () => void;
}

export function StudySetupCard({
  student,
  onChangeStudent,
  autoDetectedFields,
  attachments,
  onFilesAdded,
  onRemoveAttachment,
  onClearAttachments,
  studyText,
  onChangeStudyText,
  mcCount,
  onChangeMcCount,
  folderName,
  onPickFolder,
  previewFilename,
  status,
  isGenerating,
  onGenerate,
}: StudySetupCardProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0) onFilesAdded(files);
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const pastedFiles = items
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (pastedFiles.length > 0) {
      e.preventDefault();
      onFilesAdded(pastedFiles);
    }
  };

  const statusColor =
    status.tone === 'loading'
      ? 'text-indigo-700'
      : status.tone === 'success'
        ? 'text-emerald-700'
        : status.tone === 'error'
          ? 'text-rose-700'
          : 'text-slate-600';

  return (
    <section
      onPaste={handlePaste}
      className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Coluna Esquerda: Identificação do Aluno */}
        <div className="lg:col-span-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-indigo-600" />
                Dados do Estudo
              </h2>
              {(autoDetectedFields.name || autoDetectedFields.grade || autoDetectedFields.subject) && (
                <span className="text-xs font-semibold text-emerald-700">
                  Detectado do material
                </span>
              )}
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              O PaiTutor adapta o vocabulário e o nível dos desafios ao ano escolar informado.
            </p>

            {/* Seleção rápida de alunos */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="studentNameInput" className="text-xs font-bold text-slate-700">
                  Nome do Aluno
                </label>
                {autoDetectedFields.name && (
                  <span className="text-xs font-medium text-indigo-600">Detectado</span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 pb-1">
                {QUICK_STUDENTS.map((name) => {
                  const active = student.name.trim().toLowerCase() === name.toLowerCase();
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => onChangeStudent({ ...student, name })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>

              <input
                id="studentNameInput"
                type="text"
                value={student.name}
                onChange={(e) => onChangeStudent({ ...student, name: e.target.value })}
                placeholder="Ou digite outro nome..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none transition-colors"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="gradeInput" className="text-xs font-bold text-slate-700">
                    Ano Letivo
                  </label>
                  {autoDetectedFields.grade && (
                    <span className="text-xs font-medium text-indigo-600">Detectado</span>
                  )}
                </div>
                <input
                  id="gradeInput"
                  type="text"
                  value={student.grade}
                  onChange={(e) => onChangeStudent({ ...student, grade: e.target.value })}
                  placeholder="Ex.: 4º Ano, 6º Ano..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="subjectInput" className="text-xs font-bold text-slate-700">
                    Matéria
                  </label>
                  {autoDetectedFields.subject && (
                    <span className="text-xs font-medium text-indigo-600">Detectado</span>
                  )}
                </div>
                <input
                  id="subjectInput"
                  type="text"
                  value={student.subject}
                  onChange={(e) => onChangeStudent({ ...student, subject: e.target.value })}
                  placeholder="Ex.: Ciências, História..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none transition-colors"
                />
              </div>
            </div>
            {/* Distribuição das 10 Questões */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Composição das 10 Questões
                </span>
                <span className="text-xs font-semibold text-indigo-700 tabular-nums">
                  Total: 10 questões
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">Múltipla escolha</span>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChangeMcCount(Math.max(0, mcCount - 1))}
                      disabled={mcCount <= 0}
                      aria-label="Diminuir questões de múltipla escolha"
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center text-slate-700 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-sm font-bold text-indigo-700 tabular-nums">
                      {mcCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeMcCount(Math.min(10, mcCount + 1))}
                      disabled={mcCount >= 10}
                      aria-label="Aumentar questões de múltipla escolha"
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center text-slate-700 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">Dissertativas</span>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChangeMcCount(Math.min(10, mcCount + 1))}
                      disabled={10 - mcCount <= 0}
                      aria-label="Diminuir questões dissertativas"
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center text-slate-700 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-sm font-bold text-amber-700 tabular-nums">
                      {10 - mcCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeMcCount(Math.max(0, mcCount - 1))}
                      disabled={10 - mcCount >= 10}
                      aria-label="Aumentar questões dissertativas"
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center text-slate-700 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 text-xs text-amber-950 space-y-1.5">
            <p className="font-bold flex items-center gap-1.5 text-amber-900">
              <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Regras da Missão (10,0 pontos)</span>
            </p>
            {mcCount > 0 && (
              <p>
                {mcCount} {mcCount === 1 ? 'questão' : 'questões'} de múltipla escolha com ajuda 50/50
                opcional por 2 estrelas.
              </p>
            )}
            {10 - mcCount > 0 && (
              <p>
                {10 - mcCount} {10 - mcCount === 1 ? 'dissertativa' : 'dissertativas'} com Escudo
                Ortográfico: segunda chance antes de descontar 0,1 pt.
              </p>
            )}
            <p>Ao concluir, gera o relatório {previewFilename} automaticamente.</p>
          </div>
        </div>

        {/* Coluna Direita: Upload e Texto */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                Material Estudado (Fotos de caderno, PDF, DOCX, TXT ou texto colado)
              </span>
              <button
                type="button"
                onClick={onPickFolder}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>{folderName ? `Pasta: ${folderName}` : 'Vincular Pasta'}</span>
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-50/70'
                  : 'border-slate-200 hover:border-indigo-300 bg-slate-50/70'
              }`}
            >
              <UploadCloud className="w-8 h-8 text-indigo-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800">
                Arraste fotos ou documentos aqui, cole com Ctrl+V ou selecione abaixo
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Suporte a imagens do caderno (leitura visual via IA), PDF, DOCX, TXT e MD
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 cursor-pointer transition-colors whitespace-nowrap shrink-0">
                  <ImageIcon className="w-4 h-4 text-indigo-600" />
                  <span>Selecionar Fotos</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length > 0) onFilesAdded(files);
                      e.target.value = '';
                    }}
                  />
                </label>

                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 cursor-pointer transition-colors whitespace-nowrap shrink-0">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>Selecionar Documentos / PDF</span>
                  <input
                    type="file"
                    accept=".pdf,.txt,.md,.csv,.rtf,.doc,.docx,.json,.xml,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length > 0) onFilesAdded(files);
                      e.target.value = '';
                    }}
                  />
                </label>

                {attachments.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAttachments}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Limpar anexos</span>
                  </button>
                )}
              </div>
            </div>

            {attachments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {attachments.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.category === 'image' && item.previewUrl ? (
                        <img
                          src={item.previewUrl}
                          alt={`Pré-visualização de ${item.name}`}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                        <p className="text-xs text-slate-500 truncate tabular-nums">
                          {formatFileSize(item.size)} ·{' '}
                          {item.extractedText
                            ? item.extractedText.slice(0, 42)
                            : item.category === 'image'
                              ? 'Foto pronta para leitura da IA'
                              : item.mimeType === 'application/pdf' || item.name.toLowerCase().endsWith('.pdf')
                                ? 'PDF pronto para leitura da IA'
                                : 'Anexado'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveAttachment(item.id)}
                      aria-label={`Remover ${item.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="studyTextInput" className="text-xs font-bold text-slate-700">
                  Conteúdo ou Roteiro da Matéria
                </label>
                <span className="text-xs text-slate-500 tabular-nums">
                  {studyText.length} {studyText.length === 1 ? 'caractere' : 'caracteres'}
                </span>
              </div>
              <textarea
                id="studyTextInput"
                rows={4}
                value={studyText}
                onChange={(e) => onChangeStudyText(e.target.value)}
                placeholder="O texto extraído dos documentos aparece aqui — ou cole diretamente o resumo da matéria para estudar..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 p-3 text-sm text-slate-800 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
            <div className={`text-xs font-semibold flex items-center gap-2 ${statusColor}`}>
              {status.tone === 'loading' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : status.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : status.tone === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-indigo-600 shrink-0" />
              )}
              <span>{status.message}</span>
            </div>

            <button
              type="button"
              onClick={onGenerate}
              disabled={isGenerating}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-display font-semibold text-sm sm:text-base bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4" />
              )}
              <span>{isGenerating ? 'Preparando Missão...' : 'Iniciar Missão (10 Questões)'}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
