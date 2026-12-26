// app/game/minigames/page.tsx
'use client';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Dices, Layers, Zap, Check, RefreshCcw, Clock, type LucideIcon } from 'lucide-react';
import { useBamkongGrowth, type DailyPlayResult } from '../hooks/useBamkongGrowth';
import GameShell, { PANEL, PILL } from '../components/GameShell';
import ApGauge from '../components/ApGauge';
import { DAILY_MINIGAMES, ROULETTE_SECTIONS, type DailyMinigameId } from '../growthConfig';

interface MinigameProps {
  onPlay: (gameId: DailyMinigameId) => Promise<DailyPlayResult | null>;
  hasPlayedToday: boolean;
  /** 진행 중(연출 포함)에는 탭 이동을 막기 위해 부모에 알림 */
  onBusyChange: (busy: boolean) => void;
}

const MAX_REWARD = 3; // 룰렛·주사위·카드 공통 최대 보상
const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

const TABS: readonly { id: DailyMinigameId; name: string; Icon: LucideIcon; rewardInfo: string }[] = [
  { id: 'roulette', name: '룰렛 돌리기', Icon: Sparkles, rewardInfo: '6칸 중 3칸 꽝 · 나머지는 행동력 1 / 2 / 3' },
  { id: 'dice', name: '주사위 굴리기', Icon: Dices, rewardInfo: '두 눈의 합 6↑ +1 · 9↑ +2 · 11↑ +3' },
  { id: 'card', name: '카드 뽑기', Icon: Layers, rewardInfo: '꽝 / +1 / +2 / +3 중 하나가 숨어 있어요' },
];

const PRIMARY_BUTTON =
  'px-7 py-3 sm:px-9 sm:py-3.5 bg-gradient-to-b from-amber-400 to-orange-500 hover:brightness-105 text-white font-black rounded-full border-b-[5px] border-orange-700/80 shadow-[0_12px_20px_-10px_rgba(194,65,12,0.7)] disabled:opacity-50 disabled:cursor-not-allowed transition-[transform,filter,border-width] active:translate-y-[3px] active:border-b-2 text-base sm:text-lg [text-shadow:0_1px_0_rgba(124,45,18,0.35)] touch-manipulation';

/** 결과 문구 등장 (통통 튀며) */
function ResultText({ children, tone = 'win' }: { children: ReactNode; tone?: 'win' | 'lose' | 'info' }) {
  const color = tone === 'win' ? 'text-amber-600' : tone === 'lose' ? 'text-[#8a6a45]' : 'text-[#5c3a16]';
  return (
    <motion.p
      initial={{ opacity: 0, y: 10, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 20 }}
      className={`text-lg sm:text-2xl font-black leading-snug break-keep ${color}`}
    >
      {children}
    </motion.p>
  );
}

const triggerWinEffect = () => {
  confetti({ particleCount: 150, spread: 80, origin: { y: 0.5 }, colors: ['#f59e0b', '#fbbf24', '#d97706'] });
};

/** 다음 한국 자정(일일 미니게임 초기화)까지 남은 ms — 서버도 KST 날짜 기준으로 판정 */
function msUntilKstMidnight(): number {
  return DAY_MS - ((Date.now() + KST_OFFSET_MS) % DAY_MS);
}

function formatHms(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600).toString().padStart(2, '0');
  const m = Math.floor((total % 3600) / 60).toString().padStart(2, '0');
  const s = (total % 60).toString().padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/** 로딩이 끝난 뒤(클라이언트)에만 렌더되므로 초기값에 Date.now()를 써도 하이드레이션 문제 없음 */
function ResetCountdown({ onReset }: { onReset: () => void }) {
  const [left, setLeft] = useState(msUntilKstMidnight);
  const onResetRef = useRef(onReset);
  useEffect(() => {
    onResetRef.current = onReset;
  }, [onReset]);

  useEffect(() => {
    const id = setInterval(() => {
      const next = msUntilKstMidnight();
      setLeft(next);
      if (next < 1000) onResetRef.current(); // 자정이 지나면 서버 기준으로 다시 불러옴
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      <Clock className="w-3.5 h-3.5" /> 초기화까지 {formatHms(left)}
    </span>
  );
}

// ==========================================
// 1. 🎰 행운의 룰렛 (결과는 서버가 정하고, 그 칸에 멈추도록 연출)
// ==========================================
function RouletteGame({ onPlay, hasPlayedToday, onBusyChange }: MinigameProps) {
  const [isSpinning, setIsSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const sections = ROULETTE_SECTIONS;
  const sectionAngle = 360 / sections.length;
  const isDone = result !== null || (hasPlayedToday && !isSpinning);

  const spin = async () => {
    if (isSpinning || hasPlayedToday) return;
    setIsSpinning(true);
    onBusyChange(true);
    setResult(null);

    const played = await onPlay('roulette');
    if (!played || played.outcome.gameId !== 'roulette') {
      setIsSpinning(false);
      onBusyChange(false);
      return;
    }
    const { sectionIndex, reward } = played.outcome;

    // 해당 칸의 중앙이 12시를 향하도록 + 칸 안에서 약간의 오차
    const baseRotation = 360 * 5 + (360 - sectionIndex * sectionAngle) - sectionAngle / 2;
    const randomOffset = Math.floor(Math.random() * 40) - 20;
    setRotation((prev) => prev - (prev % 360) + baseRotation + randomOffset);

    timerRef.current = setTimeout(() => {
      setIsSpinning(false);
      onBusyChange(false);
      setResult(reward);
      played.applyResult();
      if (reward > 0) triggerWinEffect();
    }, 4000);
  };

  return (
    <div className="flex flex-col items-center gap-8 sm:gap-10">
      <div className="relative mt-3 w-56 h-56 sm:w-64 sm:h-64 md:w-[min(18rem,60vw)] md:h-[min(18rem,60vw)]">
        {/* 바늘 */}
        <div aria-hidden className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 z-30 w-0 h-0 border-x-[14px] border-x-transparent border-t-[26px] border-t-[#7c3d0c] drop-shadow-[0_3px_2px_rgba(0,0,0,0.25)]" />
        {/* 바깥 테두리(전구 장식) */}
        <div aria-hidden className="pointer-events-none absolute -inset-3 rounded-full bg-gradient-to-b from-[#8a5a24] to-[#5c3a16] shadow-[0_14px_30px_-10px_rgba(92,58,22,0.7)]">
          {Array.from({ length: 12 }, (_, i) => (
            // 원 전체 크기 래퍼를 돌리고 점은 맨 위에 고정 → 룰렛 크기와 무관하게 테두리 위에 놓임
            <span key={i} className="absolute inset-0" style={{ transform: `rotate(${i * 30 + 15}deg)` }}>
              <span
                className={`absolute left-1/2 top-[3px] w-2 h-2 -ml-1 rounded-full shadow-[0_0_6px_rgba(252,211,77,0.9)] ${
                  isSpinning && i % 2 === 0 ? 'bg-amber-100 animate-pulse' : 'bg-amber-300'
                }`}
              />
            </span>
          ))}
        </div>
        <div
          className="relative w-full h-full rounded-full border-4 border-[#f3d9a8] shadow-[inset_0_0_0_2px_rgba(124,61,12,0.25)] overflow-hidden transition-transform duration-[4000ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] will-change-transform"
          style={{
            transform: `rotate(${rotation}deg)`,
            background: `conic-gradient(
              #fff7e3 0deg 60deg, #fcd88a 60deg 120deg,
              #fff7e3 120deg 180deg, #fcd88a 180deg 240deg,
              #fff7e3 240deg 300deg, #fcd88a 300deg 360deg)`,
          }}
          aria-hidden
        >
          {sections.map((reward, idx) => (
            <Fragment key={idx}>
              <div
                className="absolute top-0 left-1/2 w-[3px] h-1/2 bg-amber-600/40 -translate-x-1/2 origin-bottom z-10"
                style={{ transform: `rotate(${idx * sectionAngle}deg)` }}
              />
              <div
                className="absolute inset-0 w-full h-full flex justify-center text-lg sm:text-xl font-black pt-4 sm:pt-5 text-amber-900 z-20"
                style={{ transform: `rotate(${idx * sectionAngle + sectionAngle / 2}deg)` }}
              >
                {reward === 0 ? '💥 꽝' : `⚡ ${reward}`}
              </div>
            </Fragment>
          ))}
        </div>
        <div aria-hidden className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 sm:w-14 sm:h-14 grid place-items-center bg-gradient-to-b from-amber-400 to-orange-600 rounded-full border-4 border-[#fff7e3] shadow-lg z-10 text-xl">🌰</div>
      </div>

      <div className="text-center min-h-[4rem] flex items-center justify-center px-4" aria-live="polite">
        {isDone ? (
          <ResultText tone={result === null ? 'info' : result > 0 ? 'win' : 'lose'}>
            {result !== null
              ? result > 0 ? `축하합니다! 행동력 ${result} 획득! 🎉` : '앗... 꽝입니다! 내일 다시 도전하세요.'
              : '오늘 이미 참여하셨습니다! 내일 봬요!'}
          </ResultText>
        ) : (
          <button onClick={spin} disabled={isSpinning || hasPlayedToday} className={PRIMARY_BUTTON}>
            {isSpinning ? '돌아가는 중...' : '룰렛 돌리기!'}
          </button>
        )}
      </div>
    </div>
  );
}

// ==========================================
// 2. 🎲 주사위 굴리기 (서버가 굴린 눈으로 멈춤)
// ==========================================
/** 3x3 격자에서 점 위치 (0~8) */
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** OS마다 모양이 다른 이모지 대신 직접 그린 주사위 */
function Die({ value }: { value: number }) {
  return (
    <span className="grid grid-cols-3 grid-rows-3 p-[14%] w-24 h-24 sm:w-28 sm:h-28 md:w-32 md:h-32 rounded-[22%] bg-gradient-to-b from-white to-[#fff1d6] border-2 border-[#e8d5b5] border-b-[6px] border-b-[#d9b987] shadow-[0_16px_24px_-12px_rgba(92,58,22,0.55)]">
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className="grid place-items-center">
          {PIPS[value]?.includes(i) && (
            <span className={`w-[70%] aspect-square rounded-full ${value === 1 ? 'bg-rose-500' : 'bg-[#5c3a16]'} shadow-[inset_0_2px_2px_rgba(0,0,0,0.35)]`} />
          )}
        </span>
      ))}
    </span>
  );
}

function DiceGame({ onPlay, hasPlayedToday, onBusyChange }: MinigameProps) {
  const [isRolling, setIsRolling] = useState(false);
  const [dice, setDice] = useState<[number, number]>([1, 1]);
  const [result, setResult] = useState<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
  }, []);

  const isDone = result !== null || (hasPlayedToday && !isRolling);

  const rollDice = async () => {
    if (isRolling || hasPlayedToday) return;
    setIsRolling(true);
    onBusyChange(true);
    setResult(null);

    const played = await onPlay('dice');
    if (!played || played.outcome.gameId !== 'dice') {
      setIsRolling(false);
      onBusyChange(false);
      return;
    }
    const { dice: finalDice, reward } = played.outcome;

    let rolls = 0;
    intervalRef.current = setInterval(() => {
      rolls++;
      if (rolls > 15) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        setDice(finalDice);
        setResult(reward);
        setIsRolling(false);
        onBusyChange(false);
        played.applyResult();
        if (reward > 0) triggerWinEffect();
        return;
      }
      setDice([Math.floor(Math.random() * 6) + 1, Math.floor(Math.random() * 6) + 1]);
    }, 100);
  };

  return (
    <div className="flex flex-col items-center gap-8 sm:gap-12">
      <div className="flex gap-6 sm:gap-10 pt-4" role="img" aria-label={`주사위 ${dice[0]}, ${dice[1]}`}>
        {dice.map((d, i) => (
          <motion.div
            key={i}
            animate={isRolling ? { y: [0, -26, 0], rotate: i === 0 ? [0, -14, 10, 0] : [0, 14, -10, 0] } : { y: 0, rotate: 0 }}
            transition={isRolling ? { duration: 0.32, repeat: Infinity, delay: i * 0.08 } : { type: 'spring', stiffness: 300, damping: 15 }}
          >
            <Die value={d} />
          </motion.div>
        ))}
      </div>
      <div className="text-center min-h-[5rem] flex items-center justify-center px-4" aria-live="polite">
        {isDone ? (
          <ResultText tone={result === null ? 'info' : result > 0 ? 'win' : 'lose'}>
            {result !== null && (
              <span className="block text-sm sm:text-base text-[#8a6a45] mb-1">두 눈의 합 {dice[0] + dice[1]}</span>
            )}
            {result !== null
              ? result > 0 ? `행동력 ${result} 획득! 🎉` : '꽝! 눈물이 주르륵...'
              : '오늘 이미 참여하셨습니다! 내일 봬요!'}
          </ResultText>
        ) : (
          <button onClick={rollDice} disabled={isRolling || hasPlayedToday} className={PRIMARY_BUTTON}>
            {isRolling ? '굴리는 중...' : '주사위 굴리기!'}
          </button>
        )}
      </div>
    </div>
  );
}

// ==========================================
// 3. 🃏 행운의 카드 뒤집기 (고른 카드의 보상을 서버가 결정)
// ==========================================
function CardGame({ onPlay, hasPlayedToday, onBusyChange }: MinigameProps) {
  const [flippedIndex, setFlippedIndex] = useState<number | null>(null);
  const [rewards, setRewards] = useState<number[]>([0, 0, 0]);
  const [isPicking, setIsPicking] = useState(false);

  const isLocked = flippedIndex !== null || hasPlayedToday || isPicking;

  const flipCard = async (idx: number) => {
    if (isLocked) return;
    setIsPicking(true);
    onBusyChange(true);
    const played = await onPlay('card');
    setIsPicking(false);
    onBusyChange(false);
    if (!played) return;

    const { reward } = played.outcome;
    setRewards((prev) => prev.map((r, i) => (i === idx ? reward : r)));
    setFlippedIndex(idx);
    played.applyResult();
    if (reward > 0) triggerWinEffect();
  };

  return (
    <div className="flex flex-col items-center gap-8 sm:gap-12 w-full">
      <div className="flex gap-2 sm:gap-4 md:gap-10 [perspective:1000px] justify-center">
        {rewards.map((reward, idx) => {
          const isFlipped = flippedIndex === idx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => flipCard(idx)}
              disabled={isLocked}
              aria-label={isFlipped ? `${idx + 1}번 카드: ${reward > 0 ? `행동력 +${reward}` : '꽝'}` : `${idx + 1}번 카드 뒤집기`}
              className={`relative w-24 h-36 sm:w-28 sm:h-40 md:w-36 md:h-52 transition-transform duration-700 [transform-style:preserve-3d] touch-manipulation disabled:cursor-default ${
                isFlipped ? '[transform:rotateY(180deg)]' : isLocked ? 'opacity-60' : 'cursor-pointer hover:-translate-y-3'
              } ${isPicking ? 'animate-pulse' : ''}`}
            >
              {/* 뒷면 */}
              <span className="absolute inset-0 w-full h-full bg-gradient-to-br from-[#8a5a24] to-[#5c3a16] rounded-xl sm:rounded-2xl border-2 sm:border-4 border-[#f3d9a8] shadow-[0_16px_24px_-12px_rgba(92,58,22,0.7)] flex items-center justify-center [backface-visibility:hidden]">
                <span className="w-[80%] h-[85%] border-2 border-dashed border-amber-300/40 rounded-lg sm:rounded-xl flex items-center justify-center">
                  <span className="text-3xl sm:text-5xl drop-shadow-md">🌰</span>
                </span>
              </span>
              {/* 앞면 */}
              <span className="absolute inset-0 w-full h-full bg-gradient-to-b from-white to-[#fff1d6] rounded-xl sm:rounded-2xl border-2 sm:border-4 border-amber-400 shadow-[0_16px_24px_-12px_rgba(92,58,22,0.55)] flex flex-col items-center justify-center [transform:rotateY(180deg)] [backface-visibility:hidden]">
                <span className="text-4xl sm:text-5xl md:text-6xl mb-2 sm:mb-3 drop-shadow-md">{reward > 0 ? '⚡' : '💥'}</span>
                <span className="font-black text-amber-800 text-base sm:text-xl md:text-2xl">{reward > 0 ? `+${reward}` : '꽝'}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="min-h-[2rem] flex items-center text-center px-4" aria-live="polite">
        <p className="text-sm sm:text-lg font-black text-[#5c3a16] bg-[#fff3dc] px-4 sm:px-6 py-2 rounded-full border border-[#e8d5b5] break-keep">
          {flippedIndex !== null
            ? rewards[flippedIndex] > 0 ? `행동력 ${rewards[flippedIndex]} 획득! 내일 또 만나요!` : '아쉽게도 꽝! 내일 다시 도전해 보세요!'
            : hasPlayedToday ? '오늘 이미 참여하셨습니다! 내일 봬요!'
            : isPicking ? '카드를 뒤집는 중...' : '세 장의 카드 중 하나를 선택하세요!'}
        </p>
      </div>
    </div>
  );
}

// ==========================================
// 행동력 충전소 (하루 1회 미니게임 허브)
// ==========================================
export default function MiniGamesPage() {
  const { ap, MAX_AP, playedGames, handleMinigamePlay, isLoading, loadError, reload } = useBamkongGrowth();
  const [selectedTab, setSelectedTab] = useState<DailyMinigameId | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // 직접 고르기 전에는 아직 안 한 첫 게임을 보여줌
  const activeTab: DailyMinigameId =
    selectedTab ?? DAILY_MINIGAMES.find((id) => !playedGames[id]) ?? 'roulette';
  const remaining = DAILY_MINIGAMES.filter((id) => !playedGames[id]).length;
  const isAllPlayed = remaining === 0;
  const activeInfo = TABS.find((t) => t.id === activeTab);

  // 시작한 게임의 탭을 고정: 고정하지 않으면 완료 처리되는 순간 다음 게임으로 넘어가 결과가 보이지 않음
  const playInCurrentTab = (gameId: DailyMinigameId) => {
    setSelectedTab(gameId);
    return handleMinigamePlay(gameId);
  };

  if (isLoading) {
    return (
      <GameShell backHref="/game" backLabel="밤콩 온실로 돌아가기" backLabelShort="온실로">
        <div className="flex-1 grid place-items-center">
          <div className={`${PANEL} px-8 py-6 flex items-center gap-3`}>
            <motion.span
              className="text-3xl"
              animate={{ rotate: [0, 15, -15, 0] }}
              transition={{ duration: 0.9, repeat: Infinity }}
              aria-hidden
            >
              🎲
            </motion.span>
            <p className="font-black text-[#8a5a24]">행동력 충전소 입장 중...</p>
          </div>
        </div>
      </GameShell>
    );
  }

  if (loadError) {
    return (
      <GameShell backHref="/game" backLabel="밤콩 온실로 돌아가기" backLabelShort="온실로">
        <div className="flex-1 grid place-items-center px-6">
          <div className={`${PANEL} px-8 py-8 flex flex-col items-center gap-4 text-center max-w-sm`}>
            <span className="text-4xl" aria-hidden>🥀</span>
            <p className="text-lg font-black">게임 데이터를 불러오지 못했어요</p>
            <button
              onClick={reload}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-black border-b-4 border-amber-700 active:border-b-0 active:translate-y-1 transition-all"
            >
              <RefreshCcw className="w-4 h-4" /> 다시 시도
            </button>
          </div>
        </div>
      </GameShell>
    );
  }

  // 받을 수 있는 최대 보상보다 빈 자리가 적으면 넘치는 만큼 사라짐 (서버가 MAX_AP로 자름)
  const room = MAX_AP - ap;
  const overflowWarning =
    !isAllPlayed && room < MAX_REWARD
      ? room <= 0
        ? '행동력이 가득 차 있어서 지금 받으면 보상이 사라져요. 먼저 온실에서 행동력을 써 주세요!'
        : `행동력이 ${room}칸만 비어 있어요. 그 이상 당첨되면 넘치는 만큼은 사라져요.`
      : null;

  return (
    <GameShell
      backHref="/game"
      backLabel="밤콩 온실로 돌아가기"
      backLabelShort="온실로"
      backDisabled={isBusy}
      headerRight={
        <div className={PILL}>
          <ApGauge ap={ap} max={MAX_AP} compact />
        </div>
      }
    >
      <main className="flex-1 w-full max-w-3xl mx-auto flex flex-col items-center px-4 sm:px-6 pt-6 sm:pt-8 pb-12">
        {/* 제목 */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="text-center mb-5 sm:mb-6"
        >
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#5c3a16] [text-shadow:0_2px_0_#fff,0_6px_18px_rgba(255,255,255,0.8)]">
            행동력 충전소 <span aria-hidden>🍀</span>
          </h1>
          <p className="mt-3 inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs sm:text-sm font-bold text-[#8a6a45] bg-[#fffaf1]/90 border border-[#e8d5b5] px-4 py-2 rounded-full">
            {isAllPlayed ? (
              <>
                오늘 도전 완료! <span aria-hidden>💤</span>
                <span className="text-[#d6c19c]" aria-hidden>·</span>
                <span className="text-amber-700"><ResetCountdown onReset={reload} /></span>
              </>
            ) : (
              <>
                매일 한 번씩 도전해서 행동력을 받으세요
                <span className="text-[#d6c19c]" aria-hidden>·</span>
                <span>남은 도전 <span className="font-black text-amber-700">{remaining}/{DAILY_MINIGAMES.length}</span></span>
              </>
            )}
          </p>
        </motion.div>

        <AnimatePresence>
          {overflowWarning && (
            <motion.div
              role="status"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="w-full max-w-xl overflow-hidden"
            >
              <div className="mb-4 sm:mb-5 flex items-start gap-2 bg-amber-50 border border-amber-300 text-amber-900 text-xs sm:text-sm font-bold px-4 py-3 rounded-2xl break-keep">
                <Zap className="w-4 h-4 mt-0.5 shrink-0 text-amber-500 fill-amber-200" aria-hidden />
                {overflowWarning}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 탭: 오늘 참여 여부 표시, 진행 중에는 이동 잠금 */}
        <div role="tablist" aria-label="미니게임 선택" className={`${PANEL} w-full p-1.5 sm:p-2 mb-4 sm:mb-5 grid grid-cols-3 gap-1.5 sm:gap-2 rounded-[1.4rem]`}>
          {TABS.map(({ id, name, Icon }) => {
            const isActive = activeTab === id;
            const isPlayed = playedGames[id];
            return (
              <button
                key={id}
                role="tab"
                aria-selected={isActive}
                disabled={isBusy && !isActive}
                onClick={() => setSelectedTab(id)}
                className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-2.5 sm:py-3 rounded-[1.1rem] font-black text-xs sm:text-[15px] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  isActive ? 'text-white' : 'text-[#8a6a45] hover:text-[#5c3a16] hover:bg-[#f6ead3]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="minigame-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-[1.1rem] bg-gradient-to-b from-amber-400 to-orange-500 border-b-4 border-orange-700/70 shadow-[0_8px_16px_-8px_rgba(194,65,12,0.7)]"
                    aria-hidden
                  />
                )}
                <Icon className="relative w-5 h-5 sm:w-5 sm:h-5" aria-hidden />
                <span className="relative">{name}</span>
                <span
                  className={`absolute -top-1.5 -right-1 sm:top-1 sm:right-1.5 grid place-items-center w-5 h-5 rounded-full border-2 border-[#fffaf1] ${
                    isPlayed ? 'bg-stone-400' : 'bg-emerald-500'
                  }`}
                  title={isPlayed ? '오늘 완료' : '도전 가능'}
                >
                  {isPlayed ? <Check className="w-3 h-3 text-white" strokeWidth={3} aria-hidden /> : <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden />}
                  <span className="sr-only">{isPlayed ? '오늘 완료' : '도전 가능'}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* 게임 영역 */}
        <section role="tabpanel" aria-label={activeInfo?.name} className={`${PANEL} w-full rounded-[2rem] sm:rounded-[2.5rem] overflow-hidden`}>
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,#fffbef_0%,#fdf0d2_55%,#f6e2b9_100%)]" />
          <div aria-hidden className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-amber-300 via-orange-400 to-amber-300 bg-[length:200%_auto] animate-gradient" />

          <div className="relative min-h-[400px] sm:min-h-[480px] px-4 sm:px-8 pt-10 pb-6 flex flex-col items-center justify-center gap-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.22 }}
                className="w-full flex justify-center"
              >
                {activeTab === 'roulette' && <RouletteGame onPlay={playInCurrentTab} hasPlayedToday={playedGames.roulette} onBusyChange={setIsBusy} />}
                {activeTab === 'dice' && <DiceGame onPlay={playInCurrentTab} hasPlayedToday={playedGames.dice} onBusyChange={setIsBusy} />}
                {activeTab === 'card' && <CardGame onPlay={playInCurrentTab} hasPlayedToday={playedGames.card} onBusyChange={setIsBusy} />}
              </motion.div>
            </AnimatePresence>
          </div>

          {activeInfo && (
            <p className="relative border-t border-dashed border-[#e8d5b5] px-4 py-3 text-[11px] sm:text-xs font-bold text-[#a8865c] text-center break-keep">
              보상 안내 · {activeInfo.rewardInfo}
            </p>
          )}
        </section>
      </main>
    </GameShell>
  );
}
