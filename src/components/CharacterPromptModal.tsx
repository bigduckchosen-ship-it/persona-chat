import { useEffect, useState } from 'react';
import { RotateCcw, Save, ShieldCheck, X } from 'lucide-react';
import type { Character, CharacterCustomization } from '../types/chat';

interface CharacterPromptModalProps {
  character: Character & { systemPrompt: string; isCustomized: boolean };
  onClose: () => void;
  onSave: (characterId: string, customization: CharacterCustomization | null) => void;
}

const MAX_PROMPT_LENGTH = 2500;

export function CharacterPromptModal({
  character,
  onClose,
  onSave,
}: CharacterPromptModalProps) {
  const [name, setName] = useState(character.name);
  const [description, setDescription] = useState(character.description);
  const [systemPrompt, setSystemPrompt] = useState(character.systemPrompt);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrompt = systemPrompt.trim();
    if (!cleanPrompt) return;

    onSave(character.id, {
      name: name.trim() || character.name,
      description: description.trim() || character.description,
      systemPrompt: cleanPrompt.slice(0, MAX_PROMPT_LENGTH),
    });
    onClose();
  };

  const handleReset = () => {
    onSave(character.id, null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-surface-700 bg-surface-900 shadow-2xl animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-surface-800">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl bg-gradient-to-br ${character.avatarGradient} flex items-center justify-center text-lg shadow`}
            >
              {character.avatarEmoji}
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Задать характер
              </h2>
              <p className="text-xs text-zinc-400">
                Системный промпт персонажа • хранится в localStorage
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-surface-800 transition"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Имя персонажа
              </label>
              <input
                type="text"
                maxLength={48}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-surface-700 bg-surface-950 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Краткое описание
              </label>
              <input
                type="text"
                maxLength={140}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-surface-700 bg-surface-950 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-accent-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-zinc-400">
                Системный промпт (характер, стиль речи, сеттинг)
              </label>
              <span className="text-[11px] text-zinc-500">
                {systemPrompt.length}/{MAX_PROMPT_LENGTH}
              </span>
            </div>
            <textarea
              rows={6}
              maxLength={MAX_PROMPT_LENGTH}
              required
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Опишите, кто этот персонаж, как разговаривает, как реагирует..."
              className="w-full rounded-xl border border-surface-700 bg-surface-950 px-3.5 py-2.5 text-sm text-zinc-100 leading-relaxed focus:outline-none focus:border-accent-500 resize-y"
            />
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-surface-850 border border-surface-700/70 p-3 text-xs text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Сервер всегда добавляет обязательный guardrail-блок со стоп-темами
              (18+, без несовершеннолетних, без реальных угроз и вреда) и учитывает
              политику провайдера.
            </span>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-surface-700 text-xs font-medium text-zinc-300 hover:bg-surface-800 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Сбросить к стандарту
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs font-medium text-zinc-200 transition"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={!systemPrompt.trim()}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-accent-500 hover:bg-accent-400 disabled:opacity-40 text-xs font-semibold text-white transition"
              >
                <Save className="w-3.5 h-3.5" />
                Сохранить
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
