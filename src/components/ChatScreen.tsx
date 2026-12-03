import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Flame,
  RefreshCw,
  RotateCcw,
  Send,
  Sliders,
  Square,
  Trash2,
} from 'lucide-react';
import { ChatStreamException, streamPersonaReply } from '../api/chatClient';
import type {
  BoldnessLevel,
  Character,
  ChatErrorInfo,
  ChatMessage,
} from '../types/chat';
import { BoldnessSlider } from './BoldnessSlider';

type ResolvedCharacter = Character & {
  systemPrompt: string;
  isCustomized: boolean;
};

interface ChatScreenProps {
  character: ResolvedCharacter;
  messages: ChatMessage[];
  boldness: BoldnessLevel;
  nsfwAllowed: boolean;
  onChangeBoldness: (level: BoldnessLevel) => void;
  onUpdateMessages: (characterId: string, messages: ChatMessage[]) => void;
  onBack: () => void;
  onOpenPromptEditor: () => void;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const BOLDNESS_LABELS: Record<BoldnessLevel, string> = {
  mild: 'Мягко',
  medium: 'Средне',
  bold: 'Жёстко',
};

export function ChatScreen({
  character,
  messages,
  boldness,
  nsfwAllowed,
  onChangeBoldness,
  onUpdateMessages,
  onBack,
  onOpenPromptEditor,
}: ChatScreenProps) {
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isWaitingFirstToken, setIsWaitingFirstToken] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [errorInfo, setErrorInfo] = useState<ChatErrorInfo | null>(null);
  const [showBoldness, setShowBoldness] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const shouldAutoScrollRef = useRef(true);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    bottomAnchorRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      scrollToBottom('auto');
    }
  }, [messages, streamingContent, isWaitingFirstToken]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 90;
    shouldAutoScrollRef.current = nearBottom;
    setShowScrollBottom(!nearBottom);
  };

  const adjustTextareaHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const runCompletion = async (conversation: ChatMessage[]) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorInfo(null);
    setIsStreaming(true);
    setIsWaitingFirstToken(true);
    setStreamingContent('');
    shouldAutoScrollRef.current = true;

    let assembled = '';

    try {
      await streamPersonaReply({
        characterId: character.id,
        systemPrompt: character.systemPrompt,
        boldness,
        ageConfirmed: true,
        messages: conversation,
        signal: controller.signal,
        onToken: (token) => {
          setIsWaitingFirstToken(false);
          assembled += token;
          setStreamingContent(assembled);
        },
      });

      if (!controller.signal.aborted && assembled.trim().length > 0) {
        const assistantMsg: ChatMessage = {
          id: createId(),
          role: 'assistant',
          content: assembled.trim(),
          createdAt: Date.now(),
        };
        onUpdateMessages(character.id, [...conversation, assistantMsg]);
      } else if (!controller.signal.aborted && assembled.trim().length === 0) {
        setErrorInfo({
          code: 'LLM_EMPTY_RESPONSE',
          message: 'Модель вернула пустой ответ. Попробуйте повторить.',
          canRetry: true,
        });
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ChatStreamException) {
        setErrorInfo(err.info);
      } else {
        setErrorInfo({
          code: 'UNKNOWN_ERROR',
          message: 'Не удалось получить ответ от персонажа.',
          canRetry: true,
        });
      }
    } finally {
      setIsStreaming(false);
      setIsWaitingFirstToken(false);
      setStreamingContent('');
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleSend = (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || isStreaming) return;

    const userMsg: ChatMessage = {
      id: createId(),
      role: 'user',
      content: text,
      createdAt: Date.now(),
    };

    const nextMessages = [...messages, userMsg];
    onUpdateMessages(character.id, nextMessages);

    if (!textOverride) {
      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }

    void runCompletion(nextMessages);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    if (streamingContent.trim().length > 0) {
      const partialMsg: ChatMessage = {
        id: createId(),
        role: 'assistant',
        content: streamingContent.trim(),
        createdAt: Date.now(),
      };
      onUpdateMessages(character.id, [...messages, partialMsg]);
    }
    setIsStreaming(false);
    setIsWaitingFirstToken(false);
    setStreamingContent('');
  };

  const handleRetryLast = () => {
    if (isStreaming || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (last.role === 'user') {
      void runCompletion(messages);
    } else {
      // Retry previous user message
      const withoutLastAssistant = messages.slice(0, -1);
      if (withoutLastAssistant.length > 0) {
        onUpdateMessages(character.id, withoutLastAssistant);
        void runCompletion(withoutLastAssistant);
      }
    }
  };

  const handleResetChat = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setIsWaitingFirstToken(false);
    setStreamingContent('');
    setErrorInfo(null);
    setConfirmReset(false);
    onUpdateMessages(character.id, []);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="h-[100dvh] flex flex-col bg-surface-950">
      {/* Top Messenger Header */}
      <header className="shrink-0 z-20 border-b border-surface-800 bg-surface-900/95 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                onBack();
              }}
              className="p-2 -ml-1 rounded-xl text-zinc-400 hover:text-white hover:bg-surface-800 transition shrink-0"
              aria-label="Назад к персонажам"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div
              className={`w-10 h-10 rounded-xl bg-gradient-to-br ${character.avatarGradient} flex items-center justify-center text-xl shadow shrink-0`}
            >
              {character.avatarEmoji}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-semibold text-white truncate">
                  {character.name}
                </h1>
                {!nsfwAllowed && (
                  <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/15 text-amber-300 border border-amber-500/25">
                    Safe
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 truncate">
                {isStreaming ? (
                  <span className="text-accent-400 font-medium">печатает…</span>
                ) : (
                  <span className="text-emerald-400">в сети • {BOLDNESS_LABELS[boldness]}</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowBoldness((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium border transition ${
                showBoldness
                  ? 'border-accent-500/50 bg-accent-500/15 text-accent-300'
                  : 'border-surface-700 bg-surface-850 text-zinc-300 hover:bg-surface-800'
              }`}
              title="Уровень дерзости"
            >
              <Flame className="w-4 h-4 text-accent-400" />
              <span className="hidden sm:inline">Дерзость</span>
            </button>

            <button
              type="button"
              onClick={onOpenPromptEditor}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-surface-700 bg-surface-850 hover:bg-surface-800 text-xs font-medium text-zinc-300 transition"
              title="Редактировать системный промпт персонажа"
            >
              <Sliders className="w-4 h-4 text-zinc-400" />
              <span className="hidden sm:inline">Характер</span>
            </button>

            {confirmReset ? (
              <div className="flex items-center gap-1 bg-rose-950/70 border border-rose-500/40 rounded-xl p-1">
                <button
                  type="button"
                  onClick={handleResetChat}
                  className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-[11px] font-semibold text-white transition"
                >
                  Сбросить
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1 rounded-lg text-[11px] text-zinc-300 hover:bg-surface-800 transition"
                >
                  Отмена
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                disabled={messages.length === 0 && !isStreaming}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-surface-700 bg-surface-850 hover:bg-surface-800 disabled:opacity-40 text-xs font-medium text-zinc-300 transition"
                title="Сбросить диалог"
              >
                <Trash2 className="w-4 h-4 text-zinc-400" />
                <span className="hidden md:inline">Сбросить диалог</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {showBoldness && (
        <BoldnessSlider value={boldness} onChange={onChangeBoldness} />
      )}

      {/* Messages Feed */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="relative flex-1 overflow-y-auto px-3 sm:px-4 py-5"
      >
        <div className="max-w-3xl mx-auto space-y-4">
          {/* Greeting / Intro Bubble */}
          <div className="flex items-end gap-2.5 animate-fade-up">
            <div
              className={`w-8 h-8 rounded-xl bg-gradient-to-br ${character.avatarGradient} flex items-center justify-center text-base shrink-0 shadow`}
            >
              {character.avatarEmoji}
            </div>
            <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-bl-sm bg-surface-850 border border-surface-800 px-4 py-3 text-sm text-zinc-100 leading-relaxed shadow-sm">
              <p className="whitespace-pre-wrap">{character.greeting}</p>
            </div>
          </div>

          {/* Starter chips when chat is empty */}
          {messages.length === 0 && !isStreaming && (
            <div className="pl-10 flex flex-wrap gap-2 pt-1">
              {character.quickStarters.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => handleSend(starter)}
                  className="text-left text-xs px-3 py-2 rounded-xl border border-surface-700/80 bg-surface-900 hover:bg-surface-800 hover:border-accent-500/40 text-zinc-300 transition"
                >
                  {starter}
                </button>
              ))}
            </div>
          )}

          {/* Persisted messages */}
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2.5 animate-fade-up ${
                  isUser ? 'justify-end' : 'justify-start'
                }`}
              >
                {!isUser && (
                  <div
                    className={`w-8 h-8 rounded-xl bg-gradient-to-br ${character.avatarGradient} flex items-center justify-center text-base shrink-0 shadow`}
                  >
                    {character.avatarEmoji}
                  </div>
                )}

                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                    isUser
                      ? 'rounded-br-sm bg-gradient-to-br from-accent-600 to-rose-600 text-white'
                      : 'rounded-bl-sm bg-surface-850 border border-surface-800 text-zinc-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                  <div
                    className={`text-[10px] mt-1 text-right ${
                      isUser ? 'text-rose-100/75' : 'text-zinc-500'
                    }`}
                  >
                    {formatTime(msg.createdAt)}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Typing indicator before first token */}
          {isWaitingFirstToken && (
            <div className="flex items-end gap-2.5 animate-fade-up">
              <div
                className={`w-8 h-8 rounded-xl bg-gradient-to-br ${character.avatarGradient} flex items-center justify-center text-base shrink-0 shadow`}
              >
                {character.avatarEmoji}
              </div>
              <div className="rounded-2xl rounded-bl-sm bg-surface-850 border border-surface-800 px-4 py-3 flex items-center gap-2">
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-zinc-400 animate-pulse-dot" />
                  <span
                    className="w-2 h-2 rounded-full bg-zinc-400 animate-pulse-dot"
                    style={{ animationDelay: '0.2s' }}
                  />
                  <span
                    className="w-2 h-2 rounded-full bg-zinc-400 animate-pulse-dot"
                    style={{ animationDelay: '0.4s' }}
                  />
                </div>
                <span className="text-xs text-zinc-400">печатает…</span>
              </div>
            </div>
          )}

          {/* Live streamed assistant message */}
          {isStreaming && !isWaitingFirstToken && streamingContent && (
            <div className="flex items-end gap-2.5">
              <div
                className={`w-8 h-8 rounded-xl bg-gradient-to-br ${character.avatarGradient} flex items-center justify-center text-base shrink-0 shadow`}
              >
                {character.avatarEmoji}
              </div>
              <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-bl-sm bg-surface-850 border border-accent-500/30 px-4 py-2.5 text-sm text-zinc-100 leading-relaxed shadow-sm">
                <p className="whitespace-pre-wrap break-words">
                  {streamingContent}
                  <span className="inline-block w-1.5 h-4 ml-1 align-middle bg-accent-400 animate-pulse" />
                </p>
              </div>
            </div>
          )}

          {/* Error banner */}
          {errorInfo && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-950/35 p-3.5 text-xs sm:text-sm text-rose-200 flex items-start justify-between gap-3 animate-fade-up">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-rose-100">{errorInfo.message}</p>
                  {errorInfo.retryAfterSeconds && (
                    <p className="text-xs text-rose-300/80 mt-0.5">
                      Повторите примерно через {errorInfo.retryAfterSeconds} сек.
                    </p>
                  )}
                  <p className="text-[11px] text-rose-300/60 mt-1 font-mono">
                    Код: {errorInfo.code}
                  </p>
                </div>
              </div>
              {errorInfo.canRetry && messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleRetryLast}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-xs font-medium text-rose-100 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Повторить
                </button>
              )}
            </div>
          )}

          <div ref={bottomAnchorRef} />
        </div>

        {showScrollBottom && (
          <button
            type="button"
            onClick={() => {
              shouldAutoScrollRef.current = true;
              scrollToBottom('smooth');
            }}
            className="fixed bottom-24 right-4 sm:right-8 z-10 p-2.5 rounded-full bg-surface-800 hover:bg-surface-700 border border-surface-700 text-zinc-200 shadow-lg transition"
            aria-label="Прокрутить вниз"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Composer */}
      <footer className="shrink-0 border-t border-surface-800 bg-surface-900/95 backdrop-blur px-3 sm:px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto flex items-end gap-2">
          {messages.length > 0 && !isStreaming && !errorInfo && (
            <button
              type="button"
              onClick={handleRetryLast}
              className="p-3 rounded-xl border border-surface-700 bg-surface-850 hover:bg-surface-800 text-zinc-400 hover:text-zinc-200 transition shrink-0"
              title="Перегенерировать последний ответ"
              aria-label="Перегенерировать"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <div className="flex-1 relative">
            <textarea
              ref={textareaRef}
              rows={1}
              maxLength={4000}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                adjustTextareaHeight();
              }}
              onKeyDown={handleKeyDown}
              placeholder={`Написать ${character.name}…`}
              disabled={isStreaming}
              className="w-full rounded-2xl border border-surface-700 bg-surface-950 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-accent-500 resize-none disabled:opacity-60 leading-snug max-h-[140px]"
            />
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="p-3 rounded-2xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-rose-400 transition shrink-0"
              aria-label="Остановить генерацию"
              title="Остановить"
            >
              <Square className="w-5 h-5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={!input.trim()}
              className="p-3 rounded-2xl bg-gradient-to-r from-accent-500 to-rose-600 hover:from-accent-400 hover:to-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-md shadow-accent-500/20 transition shrink-0"
              aria-label="Отправить сообщение"
            >
              <Send className="w-5 h-5" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
