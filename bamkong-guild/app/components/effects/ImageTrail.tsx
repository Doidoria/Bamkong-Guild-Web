// app/components/effects/ImageTrail.tsx
'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { canUseHoverEffects } from './pointer';

// 트레일 이미지 (직접 그린 SVG, 장당 1~2KB). 추가·삭제는 여기만 수정
const TRAIL_IMAGES = [
  '/images/trail/cute-chestnut.svg',
  '/images/trail/cute-star.svg',
  '/images/trail/cute-acorn.svg',
  '/images/trail/cute-heart.svg',
  '/images/trail/cute-sprout.svg',
  '/images/trail/cute-moon.svg',
] as const;

const subscribeNothing = () => () => {};

/** 동시에 화면에 남는 최대 개수 (img 요소를 미리 만들어 돌려씀) */
const POOL_SIZE = 10;
/** 마우스가 이만큼(px) 움직일 때마다 1개 생성 */
const SPAWN_DISTANCE = 70;

/**
 * 부모 영역(히어로) 위에서 마우스를 따라 밤콩 이미지가 남았다 사라지는 효과.
 * - PC(마우스)에서만 이미지를 불러오고 동작. 터치·동작 줄이기 환경에선 아무것도 렌더링하지 않음
 * - DOM 생성 없이 고정 개수의 img를 순환, Web Animations API로 transform/opacity만 애니메이션
 */
export default function ImageTrail() {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRefs = useRef<(HTMLImageElement | null)[]>([]);
  // 서버에선 false, 클라이언트에선 실제 환경 값 (hydration 불일치 없음)
  const enabled = useSyncExternalStore(subscribeNothing, canUseHoverEffects, () => false);

  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;
    const area = container?.parentElement;
    if (!container || !area) return;

    let last: { x: number; y: number } | null = null;
    let poolIndex = 0;
    let imageIndex = 0;

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (last && Math.hypot(x - last.x, y - last.y) < SPAWN_DISTANCE) return;
      last = { x, y };

      const img = imgRefs.current[poolIndex];
      poolIndex = (poolIndex + 1) % POOL_SIZE;
      if (!img) return;

      img.src = TRAIL_IMAGES[imageIndex];
      imageIndex = (imageIndex + 1) % TRAIL_IMAGES.length;

      const rotate = Math.round(Math.random() * 30 - 15);
      const base = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${rotate}deg)`;
      img.getAnimations().forEach((a) => a.cancel());
      img.animate(
        [
          { transform: `${base} scale(0.4)`, opacity: 0 },
          { transform: `${base} scale(1)`, opacity: 1, offset: 0.15 },
          { transform: `${base} translateY(16px) scale(0.85)`, opacity: 0 },
        ],
        { duration: 1100, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
      );
    };

    const handleLeave = () => {
      last = null;
    };

    area.addEventListener('pointermove', handleMove, { passive: true });
    area.addEventListener('pointerleave', handleLeave);
    return () => {
      area.removeEventListener('pointermove', handleMove);
      area.removeEventListener('pointerleave', handleLeave);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div ref={containerRef} aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {Array.from({ length: POOL_SIZE }, (_, i) => (
        <img
          key={i}
          ref={(el) => {
            imgRefs.current[i] = el;
          }}
          alt=""
          src={TRAIL_IMAGES[i % TRAIL_IMAGES.length]}
          decoding="async"
<<<<<<< HEAD
          className="absolute left-0 top-0 w-12 h-12 object-contain opacity-0 drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)] will-change-transform"
=======
          className="absolute left-0 top-0 w-12 h-12 object-contain opacity-0 drop-shadow-[0_6px_10px_rgba(0,0,0,0.4)] will-change-transform"
>>>>>>> 6b75120b8e09d40fccbedf35bab66082c97d1c17
        />
      ))}
    </div>
  );
}
