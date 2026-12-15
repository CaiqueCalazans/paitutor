import { useState } from 'react';
import { Bot, Cpu, Download, FileDown, FolderOpen, KeyRound, RotateCcw, Trash2, X } from 'lucide-react';
import { REGISTERED_SKILLS } from '../agent/skills';
import type { AgentTraceEntry, GeminiModelId, ReportFormat } from '../types';

interface AgentConfigPanelProps {
  isOpen: boolean;
  onClose: () => void;
  geminiModel: GeminiModelId;
  onChangeModel: (model: GeminiModelId) => void;
  geminiConfigured: boolean | null;
  directKeySaved: boolean;
  onSaveDirectKey: (key: string) => void;
  onClearDirectKey: () => void;
  backendConfigured: boolean;
  accessCodeSaved: boolean;
  onSaveAccessCode: (code: string) => void;
  onClearAccessCode: () => void;
  systemPrompt: string;
  onChangeSystemPrompt: (value: string) => void;
  onResetSystemPrompt: () => void;
  reportFormat: ReportFormat;
  onChangeReportFormat: (fmt: ReportFormat) => void;
  previewFilename: string;
  autoGenerateFile: boolean;
  onToggleAutoGenerateFile: (checked: boolean) => void;
  folderName: string | null;
  onPickFolder: () => void;
  onClearFolder: () => void;
  onTestExport: () => void;
  trace: AgentTraceEntry[];
  onClearTrace: () => void;
}

export function AgentConfigPanel({
  isOpen,
  onClose,
  geminiModel,
  onChangeModel,
  geminiConfigured,
  directKeySaved,
  onSaveDirectKey,
  onClearDirectKey,
  backendConfigured,
  accessCodeSaved,
  onSaveAccessCode,
  onClearAccessCode,
  systemPrompt,
  onChangeSystemPrompt,
  onResetSystemPrompt,
  reportFormat,
  onChangeReportFormat,
  previewFilename,
  autoGenerateFile,
  onToggleAutoGenerateFile,
  folderName,
  onPickFolder,
  onClearFolder,
  onTestExport,
  trace,
  onClearTrace,
}: AgentConfigPanelProps) {
  const [keyDraft, setKeyDraft] = useState('');
  const [codeDraft, setCodeDraft] = useState('');
  if (!isOpen) return null;

  return (
    <section
      aria-label="Configurações do Agente PaiTutor"
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 flex items-center gap-2">
            <Bot className="w-5 h-5 text-indigo-600" />
            Painel do Agente PaiTutor e Exportação
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Modelo Gemini{' '}
            <span aria-hidden="true">·</span>{' '}
            <span className={!directKeySaved && geminiConfigured === false ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
              {directKeySaved
                ? 'Modo direto ativo neste aparelho'
                : backendConfigured
                  ? 'Backend do PaiTutor ativo — sem chave neste aparelho'
                : geminiConfigured === null
                  ? 'Verificando conexão...'
                  : geminiConfigured
                    ? 'Serviço Gemini pronto (servidor)'
                    : 'Sem servidor aqui: salve sua chave Gemini abaixo'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetSystemPrompt}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar regras</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Linha 1: Modelo Gemini + Formato RevisaQuiz */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        <div className="md:col-span-5 space-y-2">
          <label htmlFor="geminiModelSelect" className="block text-xs font-bold text-slate-700">
            Modelo Gemini
          </label>
          <select
            id="geminiModelSelect"
            value={geminiModel}
            onChange={(e) => onChangeModel(e.target.value as GeminiModelId)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
          >
            <option value="gemini-4-hydrogen">Gemini Flash (Recomendado)</option>
            <option value="gemini-3.1-flash-lite">Gemini Flash Lite (Mais rápido)</option>
          </select>
          <p className="text-xs text-slate-500">
            {directKeySaved
              ? 'As chamadas à IA saem direto deste aparelho para o Gemini, com a sua chave.'
              : 'Sem chave salva, as chamadas à IA são executadas pelo servidor da aplicação (AI Studio).'}
          </p>
        </div>

        <div className="md:col-span-7 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="reportFormatSelect" className="block text-xs font-bold text-slate-700">
              Exportação Automática ({previewFilename})
            </label>
            <span className="text-xs font-medium text-slate-500">
              {folderName ? `Pasta vinculada: ${folderName}` : 'Destino: Pasta Downloads'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              id="reportFormatSelect"
              value={reportFormat}
              onChange={(e) => onChangeReportFormat(e.target.value as ReportFormat)}
              className="flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
            >
              <option value="auto">Automático (mesmo tipo do anexo ou .txt)</option>
              <option value="txt">Texto Simples (.txt)</option>
              <option value="md">Markdown Estruturado (.md)</option>
              <option value="doc">Documento Word (.doc)</option>
              <option value="html">Relatório Visual / Impressão (.html)</option>
            </select>

            <button
              type="button"
              onClick={onPickFolder}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Vincular Pasta</span>
            </button>

            {folderName && (
              <button
                type="button"
                onClick={onClearFolder}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Desvincular</span>
              </button>
            )}

            <button
              type="button"
              onClick={onTestExport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>Testar Arquivo</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={autoGenerateFile}
              onChange={(e) => onToggleAutoGenerateFile(e.target.checked)}
              className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
            />
            <span>Gerar e salvar automaticamente o arquivo RevisaQuiz ao finalizar a 10ª questão</span>
          </label>
        </div>
      </div>

      {/* Modo direto: chave Gemini salva só neste aparelho */}
      <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
        <label htmlFor="geminiDirectKey" className="block text-xs font-bold text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
            Modo direto — sua chave Gemini (para o GitHub Pages)
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            id="geminiDirectKey"
            type="password"
            autoComplete="off"
            value={keyDraft}
            onChange={(e) => setKeyDraft(e.target.value)}
            placeholder={directKeySaved ? 'Chave já salva neste aparelho — cole outra para trocar' : 'Cole sua chave Gemini (AIza...)'}
            className="flex-1 min-w-[220px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={!keyDraft.trim()}
            onClick={() => {
              onSaveDirectKey(keyDraft);
              setKeyDraft('');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Salvar chave neste aparelho
          </button>
          {directKeySaved && (
            <button
              type="button"
              onClick={onClearDirectKey}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remover chave
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">
          A chave fica salva <strong>só no navegador deste aparelho</strong> — nunca no GitHub nem
          em servidor. É ela que faz os anexos funcionarem no endereço do GitHub Pages, onde não
          há servidor. Para segurança, restrinja a chave ao domínio{' '}
          <span className="font-mono-data">caiquecalazans.github.io</span>. Ainda não tem chave?{' '}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-indigo-700 underline"
          >
            Criar chave no AI Studio
          </a>
          . Em cada aparelho novo, salve a chave uma vez.
        </p>
      </div>

      {/* Código de acesso da família (só com backend ligado) */}
      {backendConfigured && (
        <div className="space-y-2 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
          <label htmlFor="paitutorAccessCode" className="block text-xs font-bold text-slate-700">
            Código de acesso da família
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              id="paitutorAccessCode"
              type="password"
              autoComplete="off"
              value={codeDraft}
              onChange={(e) => setCodeDraft(e.target.value)}
              placeholder={accessCodeSaved ? 'Código já salvo neste aparelho — digite outro para trocar' : 'Digite o código de acesso'}
              className="flex-1 min-w-[220px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={!codeDraft.trim()}
              onClick={() => {
                onSaveAccessCode(codeDraft);
                setCodeDraft('');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Salvar código neste aparelho
            </button>
            {accessCodeSaved && (
              <button
                type="button"
                onClick={onClearAccessCode}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover código
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Com o backend ligado, ninguém precisa de chave Gemini própria. Se o responsável
            protegeu o backend com um código, salve ele aqui uma vez neste aparelho.
          </p>
        </div>
      )}

      {/* Instruções Pedagógicas */}
      <div className="space-y-1.5">
        <label htmlFor="gemSystemPrompt" className="block text-xs font-bold text-slate-700">
          Instruções Pedagógicas do Tutor
        </label>
        <textarea
          id="gemSystemPrompt"
          rows={4}
          value={systemPrompt}
          onChange={(e) => onChangeSystemPrompt(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 p-3.5 text-sm text-slate-700 focus:outline-none transition-colors"
        />
      </div>

      {/* Skills Registradas e Trace de Execução */}
      <div className="pt-4 border-t border-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-indigo-600" />
            Skills do Agente e Histórico de Execução
          </span>
          <button
            type="button"
            onClick={onClearTrace}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Limpar histórico</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {REGISTERED_SKILLS.map((skill) => (
            <div key={skill.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="font-semibold text-slate-900">{skill.name}</div>
              <div className="text-slate-500 mt-0.5 leading-snug">{skill.description}</div>
            </div>
          ))}
        </div>

        <div className="max-h-36 overflow-y-auto font-mono-data text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-700 space-y-1">
          {trace.length === 0 ? (
            <div className="text-slate-500">Nenhuma habilidade executada ainda nesta sessão.</div>
          ) : (
            trace.slice(0, 25).map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center gap-x-2">
                <span className="text-slate-400">[{entry.time}]</span>
                <span className="font-semibold text-indigo-700">
                  {entry.skillId}.{entry.action}
                </span>
                <span className={entry.status === 'ok' ? 'text-emerald-700' : 'text-rose-700'}>
                  {entry.status === 'ok' ? 'concluído' : 'erro'}
                </span>
                <span className="text-slate-500">({entry.durationMs}ms)</span>
                {entry.error && <span className="text-rose-700">— {entry.error}</span>}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <Download className="w-3.5 h-3.5 text-slate-400" />
          <span>No celular ou tablet, use Adicionar à tela inicial no menu do navegador.</span>
        </span>
      </div>
    </section>
  );
}
