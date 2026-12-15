// app/game/components/PerkDecor.tsx
// 초월 보상 표시용 공용 컴포넌트: 캐릭터 오라 / 칭호 배지
import type { ReactNode } from 'react';
import { auraTierFor, titleFor, type AuraTier } from '../growthConfig';

/** 반딧불 5마리: 회전 반경·속도·시작 위치를 조금씩 다르게 */
const FIREFLIES = [
  { inset: '2%', duration: '7s', delay: '0s' },
  { inset: '8%', duration: '5.5s', delay: '-1.2s' },
  { inset: '-4%', duration: '9s', delay: '-3s' },
  { inset: '12%', duration: '6.5s', delay: '-4.4s' },
  { inset: '-1%', duration: '8s', delay: '-2.1s' },
] as const;

/** 별빛 반짝이 위치 (캐릭터 영역 기준 %) */
const SPARKLES = [
  { left: '22%', top: '30%', delay: '0s' },
  { left: '72%', top: '24%', delay: '-0.5s' },
  { left: '64%', top: '62%', delay: '-1.1s' },
  { left: '30%', top: '68%', delay: '-0.8s' },
] as const;

interface CharacterAuraProps {
  level: number;
  children: ReactNode;
  className?: string;
}

/**
 * 캐릭터 이미지를 감싸서 레벨에 맞는 오라를 그림 (220 반딧불 / 250 별빛 / 290 무지개)
 * 바깥 요소 크기를 그대로 따르므로 기존 레이아웃을 바꾸지 않음
 */
export function CharacterAura({ level, children, className = '' }: CharacterAuraProps) {
  const tier: AuraTier = auraTierFor(level);
  if (tier === 0) return <div className={className}>{children}</div>;

  return (
    <div className={`relative ${className}`}>
      {/* 무지개 고리 (캐릭터 뒤) */}
      {tier >= 3 && (
        <div
          aria-hidden
          className="absolute inset-[6%] rounded-full opacity-60 blur-xl animate-aura-spin bg-[conic-gradient(from_0deg,#f87171,#fbbf24,#4ade80,#38bdf8,#a78bfa,#f472b6,#f87171)] pointer-events-none"
        />
      )}
      <div className="relative">{children}</div>

      {/* 반딧불 (캐릭터 앞) */}
      {FIREFLIES.map((f, i) => (
        <div
          key={i}
          aria-hidden
          className="absolute animate-aura-orbit pointer-events-none"
          style={{ inset: f.inset, animationDuration: f.duration, animationDelay: f.delay }}
        >
          <span
            className={`absolute left-1/2 top-0 -translate-x-1/2 w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full ${
              tier >= 3
                ? 'bg-white shadow-[0_0_10px_4px_rgba(244,114,182,0.8)]'
                : 'bg-amber-100 shadow-[0_0_10px_4px_rgba(253,224,71,0.85)]'
            }`}
          />
        </div>
      ))}

      {/* 별빛 반짝이 */}
      {tier >= 2 &&
        SPARKLES.map((s, i) => (
          <span
            key={i}
            aria-hidden
            className="absolute w-3 h-3 sm:w-4 sm:h-4 animate-aura-twinkle pointer-events-none"
            style={{ left: s.left, top: s.top, animationDelay: s.delay }}
          >
            <svg viewBox="0 0 24 24" className="w-full h-full fill-[#fffbe6] drop-shadow-[0_0_4px_rgba(255,236,160,0.9)]">
              <path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z" />
            </svg>
          </span>
        ))}
    </div>
  );
}

/** 칭호 배지 (200 밤콩 마스터 / 210 초월 밤콩 / 300 전설의 밤콩) */
export function TitleBadge({ level, size = 'md' }: { level: number; size?: 'sm' | 'md' }) {
  const title = titleFor(level);
  if (!title) return null;
  const legend = level >= 300;
  return (
    <span
      className={`inline-flex items-center rounded-full font-black whitespace-nowrap border ${
        size === 'sm' ? 'px-1.5 py-px text-[10px]' : 'px-2.5 py-0.5 text-[11px] sm:text-xs'
      } ${
        legend
          ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 border-amber-500 text-amber-900 shadow-[0_0_10px_rgba(251,191,36,0.6)]'
          : 'bg-gradient-to-r from-violet-100 to-fuchsia-100 border-violet-300 text-violet-800'
      }`}
    >
      {title}
    </span>
  );
}
