// app/game/room/components/RoomEffectLayer.tsx
// 방 효과 (초월 보상): 별빛 천장 / 눈 내리는 방 — CSS 애니메이션(transform·opacity)만 사용
import type { CSSProperties } from 'react';
import type { RoomEffectId } from '../../growthConfig';
import { Z } from '../roomGrid';

/** 렌더마다 위치가 바뀌지 않도록 인덱스로 만드는 고정 난수 (0~1) */
const seeded = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const STARS = Array.from({ length: 30 }, (_, i) => ({
  left: `${4 + seeded(i, 1) * 92}%`,
  top: `${2 + seeded(i, 2) * 40}%`, // 천장·벽 윗부분
  size: 6 + seeded(i, 3) * 10,
  delay: `${-seeded(i, 4) * 3}s`,
  duration: `${1.4 + seeded(i, 5) * 2}s`,
}));

const FLAKES = Array.from({ length: 42 }, (_, i) => ({
  left: `${seeded(i, 6) * 100}%`,
  size: 3 + seeded(i, 7) * 5,
  delay: `${-seeded(i, 8) * 12}s`,
  duration: `${7 + seeded(i, 9) * 6}s`,
  drift: `${(seeded(i, 10) - 0.5) * 80}px`,
}));

export default function RoomEffectLayer({ effect }: { effect: RoomEffectId }) {
  if (effect === 'starlight') {
    return (
      <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ zIndex: Z.rug - 5 }}>
        {STARS.map((s, i) => (
          <span
            key={i}
            className="absolute animate-aura-twinkle"
            style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay, animationDuration: s.duration }}
          >
            <svg viewBox="0 0 24 24" className="w-full h-full fill-[#fff6cc] drop-shadow-[0_0_6px_rgba(255,236,160,0.95)]">
              <path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z" />
            </svg>
          </span>
        ))}
      </div>
    );
  }

  if (effect === 'snow') {
    return (
      <div
        aria-hidden
        className="absolute inset-0 overflow-hidden pointer-events-none [container-type:size]"
        style={{ zIndex: Z.portal - 50 }}
      >
        {FLAKES.map((f, i) => (
          <span
            key={i}
            className="absolute top-0 rounded-full bg-white/90 shadow-[0_0_6px_rgba(255,255,255,0.8)] animate-room-snow"
            style={{
              left: f.left,
              width: f.size,
              height: f.size,
              animationDelay: f.delay,
              animationDuration: f.duration,
              '--drift': f.drift,
            } as CSSProperties}
          />
        ))}
      </div>
    );
  }

  return null;
}
