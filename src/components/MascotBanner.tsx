import { useState } from 'react';
import { Flame, Gauge, Volume2 } from 'lucide-react';
import type { MascotState, StudentProfile } from '../types';

interface MascotBannerProps {
  mascot: MascotState;
  student: StudentProfile;
  autoRead: boolean;
  onToggleAutoRead: () => void;
  voiceRate: number;
  onChangeVoiceRate: (rate: number) => void;
}

const VOICE_SPEEDS = [1, 2, 3] as const;

export function MascotBanner({
  mascot,
  student,
  autoRead,
  onToggleAutoRead,
  voiceRate,
  onChangeVoiceRate,
}: MascotBannerProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const contextParts: string[] = [];
  if (student.name.trim()) contextParts.push(student.name.trim());
  if (student.grade.trim()) contextParts.push(student.grade.trim());
  if (student.subject.trim()) contextParts.push(student.subject.trim());

  return (
    <section
      aria-label="Tutora Coruja Cori"
      className="bg-indigo-950 text-white rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
    >
      <div className="flex items-center gap-4 min-w-0 flex-1">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0 overflow-hidden">
          {!imgFailed ? (
            <img
              src="/src/assets/images/coruja_cori_mascot_1796504664544.jpg"
              alt="Coruja Cori, mascote tutora do PaiTutor"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-3xl" role="img" aria-label="Coruja Cori">
              {mascot.emoji}
            </span>
          )}
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-indigo-200">
            <span className="font-display text-base font-semibold text-white">{mascot.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-amber-300">{mascot.mood}</span>
            {contextParts.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{contextParts.join(' · ')}</span>
              </>
            )}
          </div>
          <p className="text-sm font-medium text-indigo-50 leading-snug max-w-2xl">
            {mascot.line}
          </p>
        </div>
      </div>

      {/* Controles de voz & combo */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {mascot.combo >= 2 && (
          <div className="inline-flex items-center gap-1.5 bg-amber-400 text-amber-950 font-display font-bold px-3 py-1.5 rounded-lg text-xs tabular-nums whitespace-nowrap shrink-0">
            <Flame className="w-3.5 h-3.5" />
            <span>Combo {mascot.combo}x</span>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleAutoRead}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            autoRead
              ? 'bg-sky-500 text-white hover:bg-sky-400'
              : 'bg-indigo-900 text-indigo-100 hover:bg-indigo-800'
          }`}
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>{autoRead ? 'Leitura Auto: Ligada' : 'Leitura Auto: Desligada'}</span>
        </button>

        <div
          className="inline-flex items-center gap-1 bg-indigo-900 p-1 rounded-lg"
          role="group"
          aria-label="Velocidade da voz da Cori"
        >
          <span className="inline-flex items-center gap-1 px-2 text-xs font-semibold text-indigo-200 whitespace-nowrap shrink-0">
            <Gauge className="w-3.5 h-3.5" />
            <span>Voz:</span>
          </span>
          {VOICE_SPEEDS.map((speed) => {
            const active = Math.round(voiceRate) === speed;
            return (
              <button
                key={speed}
                type="button"
                onClick={() => onChangeVoiceRate(speed)}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  active
                    ? 'bg-amber-400 text-amber-950'
                    : 'text-indigo-100 hover:bg-indigo-800'
                }`}
              >
                {speed}x
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
