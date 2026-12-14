// app/game/minigames/page.tsx
'use client';
import { Fragment, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import confetti from 'canvas-confetti';
import { ArrowLeft, Sparkles, Dices, Layers, Zap, Check, RefreshCcw, Clock, type LucideIcon } from 'lucide-react';
import { useBamkongGrowth, type DailyPlayResult } from '../hooks/useBamkongGrowth';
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
  'px-6 py-3 sm:px-8 sm:py-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-black rounded-full shadow-[0_6px_0_0_#92400e] disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:translate-y-1 hover:shadow-[0_3px_0_0_#92400e] active:translate-y-2 active:shadow-none text-base sm:text-lg border border-orange-400/50 touch-manipulation';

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
    <div className="flex flex-col items-center gap-6 sm:gap-10 animate-fade-in">
      <div className="relative w-56 h-56 sm:w-64 sm:h-64 md:w-80 md:h-80 drop-shadow-2xl">
        <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-20 text-3xl sm:text-4xl drop-shadow-md animate-bounce" aria-hidden>👇</div>
        <div
          className="w-full h-full rounded-full border-4 border-amber-500 shadow-inner overflow-hidden transition-transform duration-[4000ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] will-change-transform"
          style={{
            transform: `rotate(${rotation}deg)`,
            background: `conic-gradient(
              #fef3c7 0deg 60deg, #fde68a 60deg 120deg,
              #fef3c7 120deg 180deg, #fde68a 180deg 240deg,
              #fef3c7 240deg 300deg, #fde68a 300deg 360deg)`,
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
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 sm:w-14 sm:h-14 bg-gradient-to-br from-amber-500 to-orange-600 rounded-full border-4 border-white shadow-lg z-10" />
      </div>

      <div className="text-center min-h-[4rem] flex items-center justify-center px-4" aria-live="polite">
        {isDone ? (
          <p className="text-lg sm:text-2xl font-black text-amber-600 animate-[bounce_0.5s_ease-in-out] break-keep">
            {result !== null
              ? result > 0 ? `축하합니다! 행동력 ${result} 획득!` : '앗... 꽝입니다! 내일 다시 도전하세요.'
              : '오늘 이미 참여하셨습니다! 내일 봬요!'}
          </p>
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
const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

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
    <div className="flex flex-col items-center gap-8 sm:gap-12 animate-fade-in">
      <div className="flex gap-4 sm:gap-8" aria-label={`주사위 ${dice[0]}, ${dice[1]}`}>
        {dice.map((d, i) => (
          <div
            key={i}
            className={`text-7xl sm:text-8xl md:text-[9rem] text-amber-600 drop-shadow-xl transition-transform ${isRolling ? 'animate-[bounce_0.3s_infinite]' : 'hover:scale-110'}`}
            aria-hidden
          >
            {DICE_FACES[d - 1]}
          </div>
        ))}
      </div>
      <div className="text-center min-h-[5rem] flex items-center justify-center px-4" aria-live="polite">
        {isDone ? (
          <p className="text-lg sm:text-xl md:text-2xl font-black text-amber-600 leading-tight break-keep">
            {result !== null && (
              <>
                주사위 합: {dice[0] + dice[1]} <br />
              </>
            )}
            {result !== null
              ? result > 0 ? `행동력 ${result} 획득!` : '꽝! 눈물이 주르륵...'
              : '오늘 이미 참여하셨습니다! 내일 봬요!'}
          </p>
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
    <div className="flex flex-col items-center gap-8 sm:gap-12 animate-fade-in w-full">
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
              <span className="absolute inset-0 w-full h-full bg-gradient-to-br from-amber-600 to-orange-700 rounded-xl sm:rounded-2xl border-2 sm:border-4 border-amber-300 shadow-lg sm:shadow-xl flex items-center justify-center [backface-visibility:hidden]">
                <span className="w-[80%] h-[85%] border-2 border-dashed border-amber-400/50 rounded-lg sm:rounded-xl flex items-center justify-center">
                  <span className="text-3xl sm:text-5xl drop-shadow-md">❓</span>
                </span>
              </span>
              {/* 앞면 */}
              <span className="absolute inset-0 w-full h-full bg-white rounded-xl sm:rounded-2xl border-2 sm:border-4 border-amber-400 shadow-lg sm:shadow-xl flex flex-col items-center justify-center [transform:rotateY(180deg)] [backface-visibility:hidden]">
                <span className="text-4xl sm:text-5xl md:text-6xl mb-2 sm:mb-3 drop-shadow-md">{reward > 0 ? '⚡' : '💥'}</span>
                <span className="font-black text-amber-800 text-base sm:text-xl md:text-2xl">{reward > 0 ? `+${reward}` : '꽝'}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="min-h-[2rem] flex items-center text-center px-4" aria-live="polite">
        <p className="text-sm sm:text-lg font-black text-stone-600 bg-white/60 px-4 sm:px-6 py-2 rounded-full border border-stone-200/50 shadow-sm break-keep">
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

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#faf8f5] flex items-center justify-center font-sans">
        <div className="text-lg sm:text-xl font-bold text-amber-700 animate-pulse">밤콩 행동력 충전소 입장 중... 🎲</div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#faf8f5] flex flex-col items-center justify-center gap-4 font-sans px-6 text-center">
        <p className="text-lg sm:text-xl font-bold text-stone-700">게임 데이터를 불러오지 못했어요 😢</p>
        <div className="flex gap-2">
          <button onClick={reload} className="flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold shadow-sm transition-colors">
            <RefreshCcw className="w-4 h-4" /> 다시 시도
          </button>
          <Link href="/game" className="px-5 py-2.5 rounded-full bg-white border border-stone-200 text-stone-600 font-bold shadow-sm hover:bg-stone-50 transition-colors">
            온실로 돌아가기
          </Link>
        </div>
      </div>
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
    <div className="min-h-screen font-sans selection:bg-amber-200 overflow-x-hidden relative text-stone-800">
      <div className="fixed inset-0 -z-20 bg-[url('/images/bg-mobile.jpg')] md:bg-[url('/images/bg-main.jpg')] bg-cover bg-top opacity-50" />

      <header className="absolute top-0 w-full z-50 p-4 sm:p-6 flex justify-between items-center">
        <Link
          href="/game"
          aria-disabled={isBusy}
          onClick={(e) => isBusy && e.preventDefault()}
          className={`group flex items-center gap-2 text-stone-600 hover:text-amber-800 font-bold bg-white/80 backdrop-blur-md px-4 sm:px-5 py-2 sm:py-2.5 rounded-full border border-stone-200 shadow-sm transition-all text-sm sm:text-base ${isBusy ? 'opacity-50 pointer-events-none' : ''}`}
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          <span className="hidden sm:inline">밤콩 온실로 돌아가기</span>
          <span className="sm:hidden">돌아가기</span>
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2 bg-white/80 backdrop-blur-md px-3 sm:px-4 py-2 rounded-full border border-amber-200 shadow-sm font-black text-amber-900 text-sm sm:text-base tabular-nums">
          <Zap className={`w-4 h-4 sm:w-5 sm:h-5 ${ap > 0 ? 'text-amber-600 fill-amber-300' : 'text-stone-400'}`} />
          행동력 {ap}/{MAX_AP}
        </div>
      </header>

      <main className="min-h-screen pt-24 sm:pt-24 pb-12 px-4 sm:px-6 w-full max-w-4xl mx-auto flex flex-col items-center">
        <div className="text-center mb-5 sm:mb-7 w-full">
          <h1 className="text-2xl sm:text-3xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-br from-amber-600 to-orange-600 mb-2 sm:mb-3 drop-shadow-sm">
            행동력 충전소 🍀
          </h1>
          <p className="text-stone-600 font-bold text-xs sm:text-sm break-keep bg-white/70 px-4 sm:px-6 py-2 rounded-full border border-stone-200/50 shadow-sm inline-flex items-center gap-2">
            {isAllPlayed ? (
              <>오늘 도전 완료! 💤 <span className="text-stone-400">·</span> <ResetCountdown onReset={reload} /></>
            ) : (
              <>매일 한 번씩 도전해서 행동력을 받으세요 · 남은 도전 <span className="text-amber-600">{remaining}/{DAILY_MINIGAMES.length}</span></>
            )}
          </p>
        </div>

        {overflowWarning && (
          <div role="status" className="w-full max-w-xl mb-5 sm:mb-6 flex items-start gap-2 bg-amber-50/95 border border-amber-300 text-amber-900 text-xs sm:text-sm font-bold px-4 py-3 rounded-2xl shadow-sm break-keep">
            <Zap className="w-4 h-4 mt-0.5 shrink-0 text-amber-500 fill-amber-200" />
            {overflowWarning}
          </div>
        )}

        {/* 탭: 오늘 참여 여부 표시, 진행 중에는 이동 잠금 */}
        <div role="tablist" aria-label="미니게임 선택" className="flex justify-center gap-2 sm:gap-3 md:gap-4 mb-6 sm:mb-8 w-full">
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
                className={`relative flex-1 min-w-[90px] sm:min-w-[120px] max-w-[180px] flex flex-col items-center justify-center gap-1 sm:gap-2 py-3 sm:py-4 rounded-[1.2rem] sm:rounded-[1.5rem] font-black text-xs sm:text-sm md:text-base transition-all shadow-sm sm:shadow-md border-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                  isActive
                    ? 'bg-gradient-to-br from-amber-50 to-orange-50 border-orange-400 text-orange-600 -translate-y-1 shadow-orange-200'
                    : 'bg-white/80 border-transparent text-stone-500 hover:bg-white hover:text-amber-600 hover:border-amber-200'
                }`}
              >
                <span
                  className={`absolute -top-2 -right-2 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-black border shadow-sm ${
                    isPlayed ? 'bg-stone-100 text-stone-500 border-stone-200' : 'bg-emerald-50 text-emerald-600 border-emerald-200'
                  }`}
                >
                  {isPlayed ? <><Check className="w-3 h-3" /> 완료</> : '도전 가능'}
                </span>
                <Icon className={`w-5 h-5 sm:w-7 sm:h-7 ${isActive && !isPlayed ? 'animate-bounce' : ''}`} />
                {name}
              </button>
            );
          })}
        </div>

        {/* 게임 영역 */}
        <div role="tabpanel" className="w-full bg-white/90 backdrop-blur-lg border border-amber-200/50 rounded-[2rem] sm:rounded-[3rem] shadow-2xl p-4 sm:p-8 md:p-12 min-h-[380px] sm:min-h-[480px] flex flex-col items-center justify-center gap-6 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-amber-300 via-orange-400 to-amber-300 bg-[length:200%_auto] animate-gradient" />
          {activeTab === 'roulette' && <RouletteGame onPlay={handleMinigamePlay} hasPlayedToday={playedGames.roulette} onBusyChange={setIsBusy} />}
          {activeTab === 'dice' && <DiceGame onPlay={handleMinigamePlay} hasPlayedToday={playedGames.dice} onBusyChange={setIsBusy} />}
          {activeTab === 'card' && <CardGame onPlay={handleMinigamePlay} hasPlayedToday={playedGames.card} onBusyChange={setIsBusy} />}
          {activeInfo && (
            <p className="text-[11px] sm:text-xs font-bold text-stone-400 text-center break-keep">보상 안내 · {activeInfo.rewardInfo}</p>
          )}
        </div>
      </main>
    </div>
  );
}
