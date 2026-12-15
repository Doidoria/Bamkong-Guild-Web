// app/game/room/minigames/page.tsx
'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Gamepad2, Lock, Play, Footprints, Layers, Hammer, type LucideIcon } from 'lucide-react';
import { useBamkongGrowth } from '@/app/game/hooks/useBamkongGrowth';
import GameShell, { PANEL, PointsPill } from '@/app/game/components/GameShell';

interface ArcadeGame {
  href: string;
  title: string;
  badge: string;
  desc: string;
  emoji: string;
  Icon: LucideIcon;
  /** 썸네일 배경 */
  art: string;
}

const GAMES: readonly ArcadeGame[] = [
  {
    href: '/game/room/minigames/acorn-dodge',
    title: '도토리 피하기',
    badge: 'HOT',
    desc: '하늘에서 쏟아지는 도토리를 피하세요! 오래 버틸수록 더 많은 포인트를 획득합니다.',
    emoji: '🌰',
    Icon: Gamepad2,
    art: 'bg-[radial-gradient(circle_at_30%_20%,#fff3d0,transparent_45%),linear-gradient(180deg,#ffe3a3,#f4b860)]',
  },
  {
    href: '/game/room/minigames/dash',
    title: '달려라 밤콩!',
    badge: '인기',
    desc: '장애물을 뛰어넘고 끝없이 달려보세요! 달린 거리에 비례하여 포인트를 획득합니다.',
    emoji: '🏃',
    Icon: Footprints,
    art: 'bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.18)_0_2px,transparent_2px_22px),linear-gradient(180deg,#bfe3a8,#7fb86a)]',
  },
  {
    href: '/game/room/minigames/stack',
    title: '도토리 쌓기',
    badge: 'NEW',
    desc: '움직이는 블록을 타이밍 맞춰 내려놓아 높이 쌓아 보세요! 딱 맞추면 PERFECT 보너스.',
    emoji: '🧱',
    Icon: Layers,
    art: 'bg-[repeating-linear-gradient(180deg,rgba(138,79,29,0.22)_0_14px,transparent_14px_18px),linear-gradient(180deg,#9cd6f7,#f7c98b)]',
  },
  {
    href: '/game/room/minigames/mole',
    title: '밤콩 두더지 잡기',
    badge: 'NEW',
    desc: '구멍에서 튀어나오는 밤콩이를 재빨리 잡으세요! 가시 밤송이는 조심해요.',
    emoji: '🔨',
    Icon: Hammer,
    art: 'bg-[radial-gradient(ellipse_at_50%_70%,#5c3a16_0_18%,transparent_19%),linear-gradient(180deg,#bfe6fb_0_20%,#a5d66d_20%,#6f9a43)]',
  },
];

const enter = (i: number) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, delay: 0.06 + i * 0.07, ease: [0.22, 1, 0.36, 1] as const },
});

export default function MinigameHubPage() {
  const { gamePoints, isLoading } = useBamkongGrowth();

  return (
    <GameShell
      backHref="/game/room"
      backLabel="내 방으로 돌아가기"
      backLabelShort="내 방으로"
      headerRight={isLoading ? undefined : <PointsPill points={gamePoints} />}
    >
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-16 flex flex-col">
        <motion.div {...enter(0)} className="text-center mb-7 sm:mb-10">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#5c3a16] [text-shadow:0_2px_0_#fff,0_6px_18px_rgba(255,255,255,0.8)]">
            밤콩 오락실 <span aria-hidden>🕹️</span>
          </h1>
          <p className="mt-3 inline-block text-xs sm:text-sm font-bold text-[#8a6a45] bg-[#fffaf1]/90 border border-[#e8d5b5] px-4 py-2 rounded-full break-keep">
            미니게임으로 포인트를 모아 상점에서 아이템을 구매하세요!
          </p>
        </motion.div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {GAMES.map((g, i) => (
            <motion.div key={g.href} {...enter(1 + i)} whileHover={{ y: -4 }}>
              <Link href={g.href} className={`${PANEL} group flex flex-col h-full p-4 sm:p-5`}>
                <div className={`relative aspect-video rounded-2xl ${g.art} border border-[#e8d5b5] overflow-hidden grid place-items-center mb-4`}>
                  <span className="text-6xl drop-shadow-[0_6px_6px_rgba(92,58,22,0.35)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" aria-hidden>
                    {g.emoji}
                  </span>
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-white/90 text-[11px] font-black text-rose-600 border border-rose-200">{g.badge}</span>
                </div>
                <h2 className="flex items-center gap-2 text-lg sm:text-xl font-black">
                  <g.Icon className="w-5 h-5 text-amber-600" aria-hidden />
                  {g.title}
                </h2>
                <p className="mt-1.5 mb-4 flex-1 text-sm font-bold text-[#8a6a45] break-keep">{g.desc}</p>
                <span className="inline-flex items-center justify-center gap-2 py-3 rounded-2xl font-black text-white bg-gradient-to-b from-amber-400 to-orange-500 border-b-[5px] border-orange-700/80 [text-shadow:0_1px_0_rgba(124,45,18,0.35)] transition-[filter] group-hover:brightness-105 group-active:translate-y-[2px] group-active:border-b-[3px]">
                  <Play className="w-4 h-4 fill-white" aria-hidden /> 플레이하기
                </span>
              </Link>
            </motion.div>
          ))}

          {/* 오픈 예정 */}
          <motion.div {...enter(1 + GAMES.length)} className={`${PANEL} flex flex-col p-4 sm:p-5 bg-[#f6ecd8]/95 border-dashed`} aria-label="비밀의 미니게임 (오픈 예정)">
            <div className="aspect-video rounded-2xl bg-[#efe0c4] border border-dashed border-[#d9c19a] grid place-items-center mb-4">
              <span className="grid place-items-center w-14 h-14 rounded-full bg-[#fffaf1] border border-[#e2cfad] text-[#b39770]">
                <Lock className="w-6 h-6" aria-hidden />
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-[#a8865c]">비밀의 미니게임</h2>
            <p className="mt-1.5 mb-4 flex-1 text-sm font-bold text-[#b39770] break-keep">새로운 게임이 곧 업데이트될 예정입니다. 조금만 기다려주세요!</p>
            <span className="py-3 rounded-2xl text-center font-black tracking-widest text-sm bg-[#e9dfcd] text-[#a8957a] border-b-[5px] border-[#cbbb9f]">COMING SOON</span>
          </motion.div>
        </div>
      </main>
    </GameShell>
  );
}
