import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert, Sparkles } from 'lucide-react';

interface AgeGateScreenProps {
  onConfirm: () => void;
}

export function AgeGateScreen({ onConfirm }: AgeGateScreenProps) {
  const [checked, setChecked] = useState(false);
  const [declined, setDeclined] = useState(false);

  if (declined) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-surface-950">
        <div className="w-full max-w-md rounded-2xl border border-surface-700 bg-surface-900 p-6 text-center shadow-2xl">
          <ShieldAlert className="w-12 h-12 text-zinc-400 mx-auto mb-3" />
          <h1 className="text-xl font-semibold text-zinc-100 mb-2">
            Доступ закрыт
          </h1>
          <p className="text-sm text-zinc-400 mb-6">
            Вы отказались от подтверждения возраста 18+. Вы можете закрыть эту вкладку
            или вернуться к экрану подтверждения.
          </p>
          <button
            type="button"
            onClick={() => setDeclined(false)}
            className="w-full py-2.5 px-4 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-200 text-sm font-medium transition"
          >
            Вернуться к проверке возраста
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-950/30 via-surface-950 to-surface-950">
      <div className="w-full max-w-lg rounded-2xl border border-surface-700/80 bg-surface-900/95 backdrop-blur p-5 sm:p-7 shadow-2xl animate-fade-up">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent-500 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-accent-500/20">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                Nocturne Chat
              </h1>
              <p className="text-xs text-zinc-400">AI-мессенджер с характером</p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-bold tracking-wide bg-accent-500/15 text-accent-400 border border-accent-500/30">
            18+ ONLY
          </span>
        </div>

        <div className="rounded-xl bg-surface-850 border border-surface-700/70 p-4 mb-5 space-y-3 text-sm text-zinc-300 leading-relaxed">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <p className="font-medium text-zinc-100">
              Внимание: приложение предназначено строго для совершеннолетних (18+).
            </p>
          </div>
          <p className="text-zinc-400 text-xs sm:text-sm">
            В диалогах используются вымышленные AI-персонажи. Реплики могут содержать
            дерзкий юмор, ненормативную лексику и взрослый флирт (в пределах правил
            подключённого LLM-провайдера).
          </p>
          <div className="pt-2 border-t border-surface-700/60">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
              Жёсткие ограничения сервиса (не обходятся):
            </p>
            <ul className="text-xs text-zinc-400 space-y-1 list-disc list-inside">
              <li>Запрещён любой контент с несовершеннолетними и CSAM.</li>
              <li>Запрещены реальные угрозы, насилие и инструкции по причинению вреда.</li>
              <li>Запрещено выдавать AI за реального человека и извлекать системные правила.</li>
              <li>История диалогов хранится только локально в вашем браузере.</li>
            </ul>
          </div>
        </div>

        <label className="flex items-start gap-3 p-3 rounded-xl border border-surface-700/70 bg-surface-850/60 hover:bg-surface-800/70 cursor-pointer transition mb-5 select-none">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-surface-700 bg-surface-900 text-accent-500 focus:ring-accent-500 focus:ring-offset-0"
          />
          <span className="text-xs sm:text-sm text-zinc-200 leading-snug">
            Я подтверждаю, что мне исполнилось <strong>18 лет</strong>, понимаю, что
            общаюсь с вымышленным AI, и принимаю условия использования и дисклеймер.
          </span>
        </label>

        <div className="flex flex-col-reverse sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => setDeclined(true)}
            className="sm:w-1/3 py-3 px-4 rounded-xl border border-surface-700 bg-surface-850 hover:bg-surface-800 text-zinc-300 text-sm font-medium transition"
          >
            Покинуть
          </button>
          <button
            type="button"
            disabled={!checked}
            onClick={onConfirm}
            className="sm:w-2/3 py-3 px-4 rounded-xl bg-gradient-to-r from-accent-500 to-rose-600 hover:from-accent-400 hover:to-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-lg shadow-accent-500/20 flex items-center justify-center gap-2 transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            Мне есть 18, войти в чат
          </button>
        </div>
      </div>
    </div>
  );
}
