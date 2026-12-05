// app/components/effects/Marquee.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import { Sparkle } from 'lucide-react';

interface MarqueeProps {
  items: readonly string[];
  ariaLabel: string;
}

/**
 * 끊김 없이 흐르는 띠.
 * - 같은 목록을 2벌 붙이고 -50%까지 이동해 이음새가 없음 (CSS transform 애니메이션 → GPU 처리)
 * - 화면 밖에 있으면 애니메이션 정지, 마우스를 올리면 일시정지
 */
export default function Marquee({ items, ariaLabel }: MarqueeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting ?? false));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 항목이 적어도 넓은 화면을 채우도록 한 벌 안에서 2번 반복
  const repeated = [...items, ...items];

  const renderList = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined} aria-label={hidden ? undefined : ariaLabel} className="flex shrink-0 items-center">
      {repeated.map((item, i) => (
        <li key={`${item}-${i}`} className="flex items-center gap-8 pr-8 md:gap-10 md:pr-10 whitespace-nowrap text-xl md:text-2xl text-stone-200">
          {item}
          <Sparkle className="w-4 h-4 md:w-5 md:h-5 text-amber-400 fill-amber-400" aria-hidden />
        </li>
      ))}
    </ul>
  );

  return (
    <div
      ref={ref}
      className="group relative overflow-hidden border-y border-white/[0.06] bg-[#15120f] py-5 md:py-6 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
    >
      <div
        className={`flex w-max animate-marquee group-hover:[animation-play-state:paused] ${inView ? '' : '[animation-play-state:paused]'}`}
      >
        {renderList(false)}
        {renderList(true)}
      </div>
    </div>
  );
}
