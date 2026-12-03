import { MessageSquare, Shield, Sliders, Sparkles, Wifi, WifiOff } from 'lucide-react';
import type { Character, ChatMessage, ServerHealth } from '../types/chat';

type ResolvedCharacter = Character & {
  systemPrompt: string;
  isCustomized: boolean;
};

interface CharacterSelectScreenProps {
  characters: ResolvedCharacter[];
  histories: Record<string, ChatMessage[]>;
  health: ServerHealth | null;
  onSelectCharacter: (characterId: string) => void;
  onEditPrompt: (character: ResolvedCharacter) => void;
  onRevokeAgeGate: () => void;
}

export function CharacterSelectScreen({
  characters,
  histories,
  health,
  onSelectCharacter,
  onEditPrompt,
  onRevokeAgeGate,
}: CharacterSelectScreenProps) {
  return (
    <div className="min-h-[100dvh] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-950/20 via-surface-950 to-surface-950">
      <header className="sticky top-0 z-20 border-b border-surface-800/80 bg-surface-950/85 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-accent-500 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-accent-500/20">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white leading-tight">
                Nocturne Chat
              </h1>
              <p className="text-[11px] text-zinc-400">
                Выбери собеседника или настрой характер
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {health ? (
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-surface-900 border border-surface-700 text-[11px] text-zinc-300">
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden sm:inline">{health.model} •</span>
                <span
                  className={
                    health.nsfwAllowed ? 'text-rose-400 font-semibold' : 'text-amber-300 font-semibold'
                  }
                >
                  {health.nsfwAllowed ? '18+ NSFW' : 'Safe Mode'}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-900 border border-rose-500/30 text-[11px] text-rose-300">
                <WifiOff className="w-3.5 h-3.5" />
                <span>Прокси не подключён</span>
              </div>
            )}

            <button
              type="button"
              onClick={onRevokeAgeGate}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-900 hover:bg-surface-800 border border-surface-700 text-[11px] text-zinc-400 hover:text-zinc-200 transition"
              title="Показать дисклеймер 18+"
            >
              <Shield className="w-3 h-3" />
              18+
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-8">
        {health && !health.apiKeyConfigured && (
          <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-200">
            На сервере не задан <code className="font-mono text-amber-100">LLM_API_KEY</code>{' '}
            (или используется placeholder). Если вы используете локальный Ollama/vLLM без ключа, это может быть нормой, иначе укажите ключ в <code className="font-mono">.env</code>.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {characters.map((char) => {
            const msgCount = histories[char.id]?.length ?? 0;

            return (
              <article
                key={char.id}
                className="group rounded-2xl border border-surface-800 hover:border-surface-700 bg-surface-900/90 p-5 flex flex-col justify-between transition shadow-lg shadow-black/20"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3.5">
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${char.avatarGradient} flex items-center justify-center text-2xl shadow-md shrink-0`}
                      >
                        {char.avatarEmoji}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-base font-bold text-white">
                            {char.name}
                          </h2>
                          {char.isCustomized && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-accent-500/15 text-accent-300 border border-accent-500/25">
                              изменён
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5">{char.role}</p>
                      </div>
                    </div>

                    {msgCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] bg-surface-800 text-zinc-300 border border-surface-700 shrink-0">
                        {msgCount} сообщ.
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-zinc-300 leading-relaxed mb-4">
                    {char.description}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 pt-3 border-t border-surface-800/80">
                  <button
                    type="button"
                    onClick={() => onEditPrompt(char)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-surface-700 bg-surface-850 hover:bg-surface-800 text-xs font-medium text-zinc-200 transition"
                  >
                    <Sliders className="w-3.5 h-3.5 text-zinc-400" />
                    Задать характер
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectCharacter(char.id)}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-accent-500 to-rose-600 hover:from-accent-400 hover:to-rose-500 text-xs sm:text-sm font-semibold text-white shadow-md shadow-accent-500/15 transition"
                  >
                    <MessageSquare className="w-4 h-4" />
                    {msgCount > 0 ? 'Продолжить чат' : 'Начать чат'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
