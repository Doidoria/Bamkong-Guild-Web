// app/components/effects/Magnetic.tsx
'use client';

import { useRef, type PointerEvent, type ReactNode } from 'react';
import { canUseHoverEffects } from './pointer';

interface MagneticProps {
  children: ReactNode;
  /** 마우스를 따라가는 비율 (0.2~0.35 권장) */
  strength?: number;
  className?: string;
}

/** 마우스가 가까이 오면 버튼이 살짝 끌려오는 효과 (터치·동작 줄이기 환경에선 꺼짐) */
export default function Magnetic({ children, strength = 0.25, className = '' }: MagneticProps) {
  const outerRef = useRef<HTMLSpanElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const frameRef = useRef(0);
  const rectRef = useRef<DOMRect | null>(null);
  const enabledRef = useRef<boolean | null>(null);

  const handleEnter = (e: PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType !== 'mouse') return;
    enabledRef.current ??= canUseHoverEffects();
    rectRef.current = outerRef.current?.getBoundingClientRect() ?? null;
  };

  const handleMove = (e: PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType !== 'mouse' || !enabledRef.current) return;
    const rect = rectRef.current;
    const el = innerRef.current;
    if (!rect || !el) return;

    const { clientX, clientY } = e;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const dx = clientX - (rect.left + rect.width / 2);
      const dy = clientY - (rect.top + rect.height / 2);
      el.style.transform = `translate(${(dx * strength).toFixed(1)}px, ${(dy * strength).toFixed(1)}px)`;
    });
  };

  const handleLeave = () => {
    cancelAnimationFrame(frameRef.current);
    rectRef.current = null;
    if (innerRef.current) innerRef.current.style.transform = '';
  };

  return (
    // 바깥 여백(p-4 -m-4)만큼 감지 영역을 넓혀서 버튼 근처에서부터 반응
    <span
      ref={outerRef}
      onPointerEnter={handleEnter}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`inline-block p-4 -m-4 ${className}`}
    >
      <span ref={innerRef} className="inline-block transition-transform duration-300 ease-out motion-reduce:transition-none">
        {children}
      </span>
    </span>
  );
}
