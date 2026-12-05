// app/components/effects/TiltCard.tsx
'use client';

import { useRef, type PointerEvent, type ReactNode } from 'react';
import { canUseHoverEffects } from './pointer';

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  /** 최대 기울기(deg) */
  max?: number;
  /** 마우스 위치를 따라가는 하이라이트. 회전된 카드처럼 모양이 안 맞으면 false */
  glare?: boolean;
  /** 하이라이트 모서리를 카드와 맞출 rounded 클래스 */
  glareClassName?: string;
}

/**
 * 마우스 방향으로 카드가 기울어지는 효과.
 * - transform만 바꾸므로 레이아웃 재계산이 없음
 * - 포인터 이벤트를 rAF로 묶어 프레임당 1번만 계산
 * - state를 쓰지 않고 ref로 style을 직접 바꿔 리렌더가 없음
 */
export default function TiltCard({ children, className = '', max = 6, glare = true, glareClassName = '' }: TiltCardProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef(0);
  const rectRef = useRef<DOMRect | null>(null);
  const enabledRef = useRef<boolean | null>(null);

  const handleEnter = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    enabledRef.current ??= canUseHoverEffects();
    // 바깥 래퍼는 회전하지 않으므로 진입 시 한 번만 위치를 읽어 둠
    rectRef.current = outerRef.current?.getBoundingClientRect() ?? null;
  };

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !enabledRef.current) return;
    const rect = rectRef.current;
    const el = innerRef.current;
    if (!rect || !el) return;

    const { clientX, clientY } = e;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const px = (clientX - rect.left) / rect.width - 0.5; // -0.5 ~ 0.5
      const py = (clientY - rect.top) / rect.height - 0.5;
      el.style.transform = `rotateX(${(-py * max * 2).toFixed(2)}deg) rotateY(${(px * max * 2).toFixed(2)}deg)`;
      el.style.setProperty('--glare-x', `${((px + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-y', `${((py + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-o', '1');
    });
  };

  const handleLeave = () => {
    cancelAnimationFrame(frameRef.current);
    rectRef.current = null;
    const el = innerRef.current;
    if (!el) return;
    el.style.transform = '';
    el.style.setProperty('--glare-o', '0');
  };

  return (
    <div
      ref={outerRef}
      onPointerEnter={handleEnter}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`[perspective:1000px] ${className}`}
    >
      <div ref={innerRef} className="relative h-full transition-transform duration-200 ease-out motion-reduce:transition-none">
        {children}
        {glare && (
          <span
            aria-hidden
            className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${glareClassName}`}
            style={{
              opacity: 'var(--glare-o, 0)',
              background: 'radial-gradient(circle at var(--glare-x, 50%) var(--glare-y, 50%), rgba(255,255,255,0.12), transparent 55%)',
            }}
          />
        )}
      </div>
    </div>
  );
}
