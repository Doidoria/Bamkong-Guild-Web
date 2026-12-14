// app/game/components/ApGauge.tsx
'use client';
import { Zap } from 'lucide-react';

interface ApGaugeProps {
  ap: number;
  max: number;
  /** compact: 헤더용 (칸 없이 숫자만) */
  compact?: boolean;
  className?: string;
}

/** 행동력(AP) 표시: 칸 게이지 + 숫자 */
export default function ApGauge({ ap, max, compact, className = '' }: ApGaugeProps) {
  const isEmpty = ap <= 0;

  return (
    <div
      role="meter"
      aria-label="행동력"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={ap}
      className={`inline-flex items-center gap-2 ${className}`}
    >
      <span
        className={`grid place-items-center w-7 h-7 rounded-full shrink-0 border ${
          isEmpty ? 'bg-stone-100 border-stone-200' : 'bg-gradient-to-b from-amber-300 to-amber-500 border-amber-600/40 shadow-[0_2px_0_rgba(146,64,14,0.35)]'
        }`}
      >
        <Zap className={`w-4 h-4 ${isEmpty ? 'text-stone-400' : 'text-white fill-white'}`} aria-hidden />
      </span>

      {!compact && (
        <span className="flex gap-[3px]" aria-hidden>
          {Array.from({ length: max }, (_, i) => (
            <span
              key={i}
              className={`w-1.5 sm:w-2 h-4 rounded-[3px] transition-colors duration-300 ${
                i < ap ? 'bg-gradient-to-b from-amber-300 to-amber-500' : 'bg-[#eadbc0]'
              }`}
            />
          ))}
        </span>
      )}

      <span className="font-black tabular-nums text-[#5c3a16] text-sm sm:text-[15px]">
        {ap}
        <span className="text-[#a8865c] font-bold">/{max}</span>
      </span>
    </div>
  );
}
