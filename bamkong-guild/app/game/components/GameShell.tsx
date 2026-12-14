// app/game/components/GameShell.tsx
'use client';
import type { MouseEvent, ReactNode } from 'react';
import Link from 'next/link';
import { MotionConfig } from 'framer-motion';
import { ArrowLeft, Coins } from 'lucide-react';

/** 게임 화면 공통 패널 스타일 (숲 배경 위 양피지 카드) */
export const PANEL =
  'relative bg-[#fffaf1]/95 border border-[#e8d5b5] rounded-[1.75rem] shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_12px_32px_-12px_rgba(92,58,22,0.35)]';

/** 헤더 알약 버튼·배지 공통 스타일 */
export const PILL =
  'inline-flex items-center gap-2 h-10 sm:h-11 px-3.5 sm:px-4 rounded-full bg-[#fffaf1]/90 border border-[#e8d5b5] text-[#5c3a16] font-bold text-sm sm:text-[15px] shadow-[0_4px_14px_-6px_rgba(92,58,22,0.4)] backdrop-blur-sm';

/** 보유 게임 포인트 표시 (방·상점·오락실 헤더) */
export function PointsPill({ points }: { points: number }) {
  return (
    <div className={`${PILL} pl-1.5`} aria-label={`보유 포인트 ${points.toLocaleString()}P`}>
      <span className="grid place-items-center w-7 h-7 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 shadow-[0_2px_0_rgba(146,64,14,0.35)]">
        <Coins className="w-4 h-4 text-white" aria-hidden />
      </span>
      <span className="tabular-nums">{points.toLocaleString()} P</span>
    </div>
  );
}

interface GameShellProps {
  backHref: string;
  backLabel: string;
  /** 짧은 화면용 뒤로가기 문구 */
  backLabelShort?: string;
  /** 진행 중일 때 뒤로가기 잠금 */
  backDisabled?: boolean;
  headerRight?: ReactNode;
  children: ReactNode;
  /** lg 이상에서 한 화면에 고정할지 (온실 페이지) */
  fitScreen?: boolean;
}

export default function GameShell({
  backHref, backLabel, backLabelShort = '뒤로', backDisabled, headerRight, children, fitScreen,
}: GameShellProps) {
  const blockWhenDisabled = (e: MouseEvent) => {
    if (backDisabled) e.preventDefault();
  };

  return (
    // 운영체제의 '동작 줄이기' 설정을 켠 사용자는 Framer Motion 이동 애니메이션 생략
    <MotionConfig reducedMotion="user">
      <div
        className={`relative min-h-dvh flex flex-col overflow-x-hidden font-sans text-[#3d2a17] selection:bg-amber-200 ${
          fitScreen ? 'lg:h-dvh lg:overflow-hidden' : ''
        }`}
      >
        {/* 배경: 일러스트 + 가독성용 따뜻한 오버레이 */}
        <div aria-hidden className="fixed inset-0 -z-20 bg-[url('/images/bg-mobile.jpg')] md:bg-[url('/images/bg-main.jpg')] bg-cover bg-center" />
        <div aria-hidden className="fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgba(255,248,235,0.35)_0%,rgba(255,244,225,0.65)_55%,rgba(120,80,40,0.35)_100%)]" />

        <header className="relative z-50 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 flex justify-between items-center gap-3">
          <Link
            href={backHref}
            onClick={blockWhenDisabled}
            aria-disabled={backDisabled}
            className={`${PILL} group hover:bg-white transition-colors ${backDisabled ? 'opacity-50 pointer-events-none' : ''}`}
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
            <span className="hidden sm:inline">{backLabel}</span>
            <span className="sm:hidden">{backLabelShort}</span>
          </Link>
          {headerRight}
        </header>

        {children}
      </div>
    </MotionConfig>
  );
}
