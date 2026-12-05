// app/components/effects/MaskReveal.tsx
'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

interface MaskRevealProps {
  children: ReactNode;
  delay?: number;
  className?: string;
}

/**
 * 텍스트가 보이지 않는 선 아래에서 밀려 올라오는 효과.
 * 화면에 들어올 때 한 번만 실행하고 관찰을 끊음 (스크롤 이벤트 미사용)
 */
export default function MaskReveal({ children, delay = 0, className = '' }: MaskRevealProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    // pb/-mb: 한글 받침이 마스크에 잘리지 않도록 아래 여유
    <span ref={ref} className={`block overflow-hidden pb-[0.12em] -mb-[0.12em] ${className}`}>
      <span
        style={{ transitionDelay: visible ? `${delay}ms` : '0ms' }}
        className={`block transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:translate-y-0 ${
          visible ? 'translate-y-0' : 'translate-y-[110%]'
        }`}
      >
        {children}
      </span>
    </span>
  );
}
