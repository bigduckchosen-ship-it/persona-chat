import { Flame } from 'lucide-react';
import type { BoldnessLevel } from '../types/chat';

interface BoldnessSliderProps {
  value: BoldnessLevel;
  onChange: (level: BoldnessLevel) => void;
}

const LEVELS: Array<{
  value: BoldnessLevel;
  index: number;
  label: string;
  temp: string;
  hint: string;
  badgeClass: string;
}> = [
  {
    value: 'mild',
    index: 0,
    label: 'Мягко',
    temp: 't=0.65',
    hint: 'Ироничный флирт, минимум резких слов',
    badgeClass: 'text-sky-300 bg-sky-500/15 border-sky-500/30',
  },
  {
    value: 'medium',
    index: 1,
    label: 'Средне',
    temp: 't=0.85',
    hint: 'Живой характер, уместный мат и уверенный флирт',
    badgeClass: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
  },
  {
    value: 'bold',
    index: 2,
    label: 'Жёстко',
    temp: 't=1.05',
    hint: 'Максимальная дерзость, острый язык и страсть',
    badgeClass: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
  },
];

export function BoldnessSlider({ value, onChange }: BoldnessSliderProps) {
  const active = LEVELS.find((l) => l.value === value) ?? LEVELS[1];

  const handleRangeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const idx = Number.parseInt(e.target.value, 10);
    const matched = LEVELS[idx] ?? LEVELS[1];
    onChange(matched.value);
  };

  return (
    <div className="px-4 py-3 bg-surface-900/95 border-b border-surface-800 animate-fade-up">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
            <Flame className="w-4 h-4 text-accent-400" />
            <span>Уровень дерзости</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${active.badgeClass}`}
            >
              {active.label} • {active.temp}
            </span>
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={2}
          step={1}
          value={active.index}
          onChange={handleRangeChange}
          aria-label="Уровень дерзости"
          className="w-full boldness-slider"
        />

        <div className="flex items-center justify-between text-[11px] text-zinc-400 mt-1.5">
          {LEVELS.map((lvl) => (
            <button
              key={lvl.value}
              type="button"
              onClick={() => onChange(lvl.value)}
              className={`transition ${
                lvl.value === value
                  ? 'text-zinc-100 font-semibold'
                  : 'hover:text-zinc-300'
              }`}
            >
              {lvl.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-zinc-500 mt-1">{active.hint}</p>
      </div>
    </div>
  );
}
