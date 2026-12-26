// app/game/page.tsx
'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import { motion, AnimatePresence, type TargetAndTransition } from 'framer-motion';
import {
  Droplet, Sun, Heart, Sparkles, Gamepad2, Gift, Home, RefreshCcw, Timer, ChevronRight,
  type LucideIcon,
} from 'lucide-react';
import { useBamkongGrowth } from './hooks/useBamkongGrowth';
import Leaderboard from './components/Leaderboard';
import RewardModal from './components/RewardModal';
import EvolutionModal from './components/EvolutionModal';
import GameShell, { PANEL, PILL } from './components/GameShell';
import ApGauge from './components/ApGauge';
import PerkModal from './components/PerkModal';
import { CharacterAura, TitleBadge } from './components/PerkDecor';
import {
  BOX_LEVEL_END,
  BOX_LEVEL_START,
  EVOLUTION_LEVEL,
  GROWTH_ACTIONS,
  LEVEL_PERKS,
  MAX_LEVEL,
  TRANSCEND_LEVEL,
  hasPerk,
  perkAt,
  type GrowthActionId,
  type LevelPerk,
} from './growthConfig';

type ActionType = GrowthActionId | 'none';

/** 버튼 모양만 정의. 경험치·비용은 growthConfig(서버와 공용)에서 가져옴 */
const ACTION_BUTTONS: readonly {
  id: GrowthActionId;
  label: string;
  Icon: LucideIcon;
  /** 버튼 앞면 + 아래쪽 두께(3D) 색 */
  face: string;
}[] = [
  { id: 'water', label: '물 주기', Icon: Droplet, face: 'from-sky-400 to-sky-500 border-sky-700/70 shadow-sky-900/20' },
  { id: 'sun', label: '햇빛 쬐기', Icon: Sun, face: 'from-amber-400 to-orange-400 border-orange-700/70 shadow-orange-900/20' },
  { id: 'fertilizer', label: '영양제', Icon: Heart, face: 'from-rose-400 to-pink-500 border-rose-700/70 shadow-rose-900/20' },
];

/** 행동별 캐릭터 반응 (Framer Motion) */
const CHARACTER_REACTION: Record<ActionType, TargetAndTransition> = {
  water: { scale: 0.92, y: 8, rotate: 0 },
  sun: { scale: 1.08, y: -14, rotate: 3 },
  fertilizer: { scale: 1.16, y: -22, rotate: -2 },
  none: { scale: 1, y: 0, rotate: 0 },
};

const ACTION_EFFECT_MS = 1500;
const FLOAT_TEXT_MS = 900;
const STAGE_COUNT = 10;

/** 화면 등장 순서 (위에서부터 살짝 늦게) */
const enter = (i: number) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, delay: 0.05 + i * 0.07, ease: [0.22, 1, 0.36, 1] as const },
});

function formatTime(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const s = (totalSeconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

/** 1~99레벨: 10레벨마다 외형 변경 (level-1 ~ level-10) */
function stageOf(level: number) {
  return Math.min(Math.floor(level / 10) + 1, STAGE_COUNT);
}

export default function GamePage() {
  const {
    user, level, exp, maxExp, ap, MAX_AP, isLoading, loadError, reload, timeUntilNextAp,
    gainExp, saveEvolution, isEvolved, skinId,
  } = useBamkongGrowth();

  const [actionType, setActionType] = useState<ActionType>('none');
  const [showEvolutionEffect, setShowEvolutionEffect] = useState(false);
  const [displayLevel, setDisplayLevel] = useState(level);
  const [isRewardModalOpen, setIsRewardModalOpen] = useState(false);
  const [isEvolutionModalOpen, setIsEvolutionModalOpen] = useState(false);
  const [floatTexts, setFloatTexts] = useState<{ id: number; text: string }[]>([]);
  const [perkToShow, setPerkToShow] = useState<LevelPerk | null>(null);

  const prevLevelRef = useRef(level);
  const isInitialLoad = useRef(true);
  const actionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const evolveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const floatIdRef = useRef(0);

  // 언마운트 시 남은 타이머 정리
  useEffect(() => () => {
    if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
    if (evolveTimerRef.current) clearTimeout(evolveTimerRef.current);
  }, []);

  // 레벨 변화 연출
  useEffect(() => {
    if (isLoading) return;

    if (isInitialLoad.current) {
      isInitialLoad.current = false;
      prevLevelRef.current = level;
      setDisplayLevel(level);
      return;
    }

    if (level > prevLevelRef.current) {
      // 외형이 바뀌는 구간(10~90레벨)만 '성장중' 연출
      if (level % 10 === 0 && level < EVOLUTION_LEVEL) {
        setShowEvolutionEffect(true);
        if (evolveTimerRef.current) clearTimeout(evolveTimerRef.current);
        evolveTimerRef.current = setTimeout(() => {
          setShowEvolutionEffect(false);
          setDisplayLevel(level);
          confetti({ particleCount: 180, spread: 90, origin: { y: 0.55 }, colors: ['#f59e0b', '#fbbf24', '#d97706', '#fde68a'] });
        }, ACTION_EFFECT_MS);
      } else {
        setDisplayLevel(level);
        confetti({ particleCount: 120, spread: 75, origin: { y: 0.55 }, colors: ['#f59e0b', '#fbbf24', '#d97706'] });
      }

      const perk = perkAt(level);
      if (perk) setPerkToShow(perk);
      // 210부터는 초월 보상과 랜덤 박스를 함께 받음
      if (level >= BOX_LEVEL_START && level <= BOX_LEVEL_END && level % 10 === 0) {
        toast.success(`Lv.${level} 달성! 랜덤 박스를 획득했어요 🎁`, { description: '내 밤콩이 방에서 열어볼 수 있어요.' });
      } else if (level === TRANSCEND_LEVEL) {
        toast.success('Lv.200 달성! 이제부터 초월 구간이에요 🌰', { description: '10레벨마다 특별한 초월 보상이 기다려요.' });
      } else if (level === EVOLUTION_LEVEL) {
        toast.success('Lv.100 달성! 이제 최종 진화를 할 수 있어요 ✨');
      }
    } else if (level < prevLevelRef.current) {
      setDisplayLevel(level);
    }
    prevLevelRef.current = level;
  }, [level, isLoading]);

  const handleAction = (type: GrowthActionId) => {
    if (!gainExp(type)) return;
    // 연속 클릭 시 이전 타이머가 새 연출을 일찍 끄지 않도록 교체
    if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
    setActionType(type);
    actionTimerRef.current = setTimeout(() => setActionType('none'), ACTION_EFFECT_MS);

    const id = ++floatIdRef.current;
    setFloatTexts((prev) => [...prev.slice(-3), { id, text: `+${GROWTH_ACTIONS[type].exp} EXP` }]);
    setTimeout(() => setFloatTexts((prev) => prev.filter((t) => t.id !== id)), FLOAT_TEXT_MS);
  };

  if (isLoading) {
    return (
      <GameShell backHref="/" backLabel="메인으로">
        <div className="flex-1 grid place-items-center">
          <div className={`${PANEL} px-8 py-6 flex items-center gap-3`}>
            <motion.span
              className="text-3xl"
              animate={{ y: [0, -8, 0] }}
              transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
              aria-hidden
            >
              🌰
            </motion.span>
            <p className="font-black text-[#8a5a24]">밤콩이 온실 입장 중...</p>
          </div>
        </div>
      </GameShell>
    );
  }

  // 로드 실패: 기본값(Lv.1)을 진짜 데이터처럼 보여주지 않고 재시도 안내
  if (loadError || !user) {
    return (
      <GameShell backHref="/" backLabel="메인으로">
        <div className="flex-1 grid place-items-center px-6">
          <div className={`${PANEL} px-8 py-8 flex flex-col items-center gap-4 text-center max-w-sm`}>
            <span className="text-4xl" aria-hidden>🥀</span>
            <p className="text-lg font-black">게임 데이터를 불러오지 못했어요</p>
            <p className="text-sm text-[#8a6a45] break-keep">잠시 후 다시 시도해 주세요. 계속 안 되면 다시 로그인해 주세요.</p>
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

  const isMaxLevel = level >= MAX_LEVEL;
  const needsEvolution = level >= EVOLUTION_LEVEL && !isEvolved;
  const expPercent = isMaxLevel ? 100 : Math.min(100, (exp / maxExp) * 100);
  const stage = stageOf(displayLevel);
  const characterSrc = isEvolved && skinId
    ? `/images/evolutions/final-${skinId}.png`
    : `/images/characters/level-${stage}.png`;

  return (
    <GameShell
      backHref="/"
      backLabel="메인으로"
      fitScreen
      headerRight={
        <div className={`${PILL} pl-1.5 max-w-[60vw] sm:max-w-none`}>
          {user.image ? (
            <img src={user.image} alt="" width={32} height={32} className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-white shadow-sm object-cover bg-stone-100 shrink-0" />
          ) : (
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-amber-100 grid place-items-center text-sm shrink-0" aria-hidden>🌰</span>
          )}
          <span className="truncate">{user.guildNickname || user.name}님</span>
        </div>
      }
    >
      <main className="flex-1 w-full max-w-6xl mx-auto grid lg:grid-cols-[minmax(0,1fr)_380px] gap-5 sm:gap-6 lg:gap-8 px-4 sm:px-6 pt-5 sm:pt-6 pb-8 lg:min-h-0">
        {/* ===== 왼쪽: 내 밤콩이 ===== */}
        <div className="flex flex-col items-center gap-4 sm:gap-5 lg:min-h-0 lg:justify-center">

          {/* 상태 카드 */}
          <motion.section {...enter(0)} aria-label="내 밤콩이 상태" className={`${PANEL} w-full max-w-xl p-4 sm:p-5`}>
            <div className="flex items-center gap-4">
              {/* 레벨 메달 */}
              <div className="relative shrink-0 w-[4.5rem] h-[4.5rem] sm:w-20 sm:h-20 rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 p-[3px] shadow-[0_4px_0_#b45309,0_10px_18px_-6px_rgba(180,83,9,0.6)]">
                <div className="w-full h-full rounded-full bg-gradient-to-b from-[#fff6df] to-[#ffe7b3] grid place-items-center border border-amber-600/20 overflow-hidden">
                  <div className="text-center leading-none">
                    <span className="block text-[10px] sm:text-[11px] font-black text-amber-700/80 tracking-wider">
                      {isMaxLevel ? 'MAX' : hasPerk(level, 'title') ? '★ LV' : 'LV'}
                    </span>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={level}
                        initial={{ y: 14, opacity: 0, scale: 0.7 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: -14, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                        className="block text-2xl sm:text-[1.7rem] font-black text-[#7c3d0c] tabular-nums"
                      >
                        {level}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <h1 className="font-black text-base sm:text-lg truncate flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{isEvolved ? '최종 진화한 밤콩' : '무럭무럭 자라는 밤콩'}</span>
                    <TitleBadge level={level} size="sm" />
                  </h1>
                  <span className="text-[11px] sm:text-xs font-bold text-[#a8865c] tabular-nums shrink-0">
                    {isMaxLevel ? '최고 레벨 달성!' : `${exp} / ${maxExp} EXP`}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="경험치"
                  aria-valuemin={0}
                  aria-valuemax={maxExp}
                  aria-valuenow={isMaxLevel ? maxExp : exp}
                  className="relative h-4 sm:h-5 rounded-full bg-[#efe0c4] shadow-[inset_0_2px_3px_rgba(92,58,22,0.18)] overflow-hidden"
                >
                  <motion.div
                    key={level}
                    initial={{ width: 0 }}
                    animate={{ width: `${expPercent}%` }}
                    transition={{ type: 'spring', stiffness: 110, damping: 20 }}
                    className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-amber-400 bg-[length:200%_auto] animate-gradient"
                  >
                    <span className="absolute inset-x-1 top-[2px] h-[35%] rounded-full bg-white/45" aria-hidden />
                  </motion.div>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-dashed border-[#e8d5b5] flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <ApGauge ap={ap} max={MAX_AP} />
              {ap < MAX_AP && !isMaxLevel ? (
                <span className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-bold text-[#8a6a45]">
                  <Timer className="w-3.5 h-3.5" aria-hidden />
                  다음 충전 <span className="font-black text-amber-700 tabular-nums">{formatTime(timeUntilNextAp)}</span>
                </span>
              ) : (
                <span className="text-xs sm:text-[13px] font-bold text-emerald-700">행동력 가득!</span>
              )}
            </div>
          </motion.section>

          {/* 캐릭터 무대 */}
          <motion.section
            {...enter(1)}
            aria-label="밤콩이"
            className={`${PANEL} w-full max-w-[17rem] sm:max-w-sm lg:max-w-[min(22rem,40vh)] aspect-square overflow-hidden`}
          >
            <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,#fff7df_0%,#fdebc4_45%,#f3d9a8_100%)]" />
            <div
              aria-hidden
              className={`absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(255,214,120,0.55),transparent_60%)] transition-opacity duration-300 ${actionType !== 'none' ? 'opacity-100' : 'opacity-0'}`}
            />
            {/* 받침(이끼 언덕) */}
            <div aria-hidden className="absolute bottom-[10%] left-1/2 -translate-x-1/2 w-[62%] h-[13%] rounded-[100%] bg-[radial-gradient(ellipse_at_center,rgba(110,140,60,0.55),rgba(110,140,60,0.15)_60%,transparent_72%)]" />

            <span className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full bg-white/80 border border-[#e8d5b5] text-[11px] font-black text-[#8a5a24]">
              {isEvolved ? '최종 진화' : `성장 ${stage}/${STAGE_COUNT}단계`}
            </span>

            {/* +EXP 떠오르는 글자 */}
            <div aria-hidden className="absolute inset-x-0 top-[34%] z-40 flex justify-center pointer-events-none">
              <AnimatePresence>
                {floatTexts.map((t) => (
                  <motion.span
                    key={t.id}
                    initial={{ opacity: 0, y: 10, scale: 0.8 }}
                    animate={{ opacity: 1, y: -28, scale: 1 }}
                    exit={{ opacity: 0, y: -44 }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                    className="absolute font-black text-lg sm:text-xl text-amber-600 [text-shadow:0_2px_0_#fff,0_0_8px_rgba(255,255,255,0.9)]"
                  >
                    {t.text}
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>

            <AnimatePresence>
              {showEvolutionEffect && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-40 grid place-items-center bg-white/55 backdrop-blur-[2px]"
                >
                  <motion.p
                    animate={{ scale: [1, 1.08, 1] }}
                    transition={{ duration: 0.5, repeat: Infinity }}
                    className="text-3xl sm:text-4xl font-black text-amber-600 [text-shadow:0_3px_0_#fff]"
                  >
                    성장중...
                  </motion.p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 행동 이펙트 */}
            <AnimatePresence>
              {actionType === 'water' && (
                <motion.div
                  key="water"
                  initial={{ opacity: 0, x: 10, y: -6 }}
                  animate={{ opacity: 1, x: 0, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="absolute top-[8%] right-[10%] z-30 flex flex-col items-center"
                  aria-hidden
                >
                  <img src="/images/water-can.png" alt="" className="w-14 h-14 sm:w-16 sm:h-16 md:w-20 md:h-20 object-contain drop-shadow-lg -rotate-48 scale-x-[-1] mb-1" />
                  <div className="flex gap-1 text-xs sm:text-sm">
                    <span className="animate-[ping_0.8s_ease-in-out_infinite]">💧</span>
                    <span className="animate-[ping_0.8s_ease-in-out_infinite_100ms]">💧</span>
                  </div>
                </motion.div>
              )}
              {actionType === 'sun' && (
                <motion.div
                  key="sun"
                  initial={{ opacity: 0, y: -12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="absolute top-[6%] left-1/2 -translate-x-1/2 z-30"
                  aria-hidden
                >
                  <span className="text-5xl sm:text-6xl drop-shadow-[0_0_30px_rgba(251,191,36,0.9)] inline-block animate-[spin_4s_linear_infinite]">☀️</span>
                </motion.div>
              )}
              {actionType === 'fertilizer' && (
                <motion.div
                  key="fertilizer"
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute top-[8%] left-1/2 -translate-x-1/2 z-30"
                  aria-hidden
                >
                  <img src="/images/fertilizer.png" alt="" className="w-14 h-14 sm:w-16 sm:h-16 md:w-20 md:h-20 object-contain drop-shadow-lg" />
                </motion.div>
              )}
            </AnimatePresence>

            {/* 캐릭터: 바깥은 행동 반응(motion), 안쪽은 대기 둥실(CSS) */}
            <div className="absolute inset-0 z-10 grid place-items-center pt-[6%]">
              <motion.div
                animate={CHARACTER_REACTION[actionType]}
                transition={{ type: 'spring', stiffness: 260, damping: 14 }}
                className="w-[74%] aspect-square"
              >
                <CharacterAura level={level} className={actionType === 'none' ? 'w-full h-full animate-bounce-slow' : 'w-full h-full'}>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.img
                      key={characterSrc}
                      src={characterSrc}
                      alt={isEvolved ? '밤콩 최종 진화체' : `밤콩 캐릭터 ${stage}단계`}
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.1 }}
                      transition={{ duration: 0.35 }}
                      className="w-full aspect-square object-contain drop-shadow-[0_10px_12px_rgba(92,58,22,0.3)]"
                    />
                  </AnimatePresence>
                </CharacterAura>
              </motion.div>
            </div>
          </motion.section>

          {/* 성장 버튼 */}
          <motion.div {...enter(2)} className="w-full max-w-xl">
            {needsEvolution ? (
              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ y: 3 }}
                onClick={() => setIsEvolutionModalOpen(true)}
                className="group relative w-full flex items-center justify-center gap-3 py-4 sm:py-5 rounded-[1.4rem] bg-gradient-to-b from-fuchsia-400 to-purple-600 text-white border-b-[6px] border-purple-900/70 shadow-[0_14px_24px_-10px_rgba(126,34,206,0.6)] overflow-hidden"
              >
                <Sparkles className="w-6 h-6 sm:w-7 sm:h-7 animate-pulse" />
                <span className="font-black text-lg sm:text-xl [text-shadow:0_2px_0_rgba(88,28,135,0.5)]">밤콩이 최종 진화시키기</span>
                <span aria-hidden className="absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-[shimmer-band_2.4s_ease-in-out_infinite]" />
              </motion.button>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                {ACTION_BUTTONS.map(({ id, label, Icon, face }) => {
                  const { exp: gain, cost } = GROWTH_ACTIONS[id];
                  const disabled = ap < cost || isMaxLevel;
                  return (
                    <motion.button
                      key={id}
                      whileHover={disabled ? undefined : { y: -3 }}
                      whileTap={disabled ? undefined : { y: 4, scale: 0.98 }}
                      onClick={() => handleAction(id)}
                      disabled={disabled}
                      aria-label={`${label}: 행동력 ${cost} 사용, 경험치 ${gain} 획득`}
                      className={`relative flex flex-col items-center gap-1 sm:gap-1.5 pt-3 pb-2.5 sm:pt-4 sm:pb-3 rounded-[1.2rem] sm:rounded-[1.4rem] border-b-[5px] touch-manipulation select-none transition-[filter,opacity] ${
                        disabled
                          ? 'bg-[#e9dfcd] border-[#cbbb9f] text-[#a8957a] cursor-not-allowed'
                          : `bg-gradient-to-b ${face} text-white shadow-lg hover:brightness-105`
                      }`}
                    >
                      <span className={`grid place-items-center w-10 h-10 sm:w-12 sm:h-12 rounded-full ${disabled ? 'bg-white/40' : 'bg-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]'}`}>
                        <Icon className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden />
                      </span>
                      <span className="font-black text-[13px] sm:text-[15px] leading-tight [text-shadow:0_1px_0_rgba(0,0,0,0.15)]">{label}</span>
                      <span className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-black">
                        <span className={`px-1.5 py-0.5 rounded-full ${disabled ? 'bg-white/50' : 'bg-black/15'}`}>⚡{cost}</span>
                        <span className="opacity-90">+{gain} EXP</span>
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </motion.div>
        </div>

        {/* ===== 오른쪽: 랭킹·메뉴 ===== */}
        <div className="w-full max-w-xl mx-auto lg:max-w-none flex flex-col gap-4 sm:gap-5 lg:min-h-0">
          <motion.div {...enter(3)} className="lg:flex-1 lg:min-h-0 flex flex-col">
            <Leaderboard myId={user.id} />
          </motion.div>

          <motion.nav {...enter(4)} aria-label="게임 메뉴" className="grid grid-cols-2 gap-3 sm:gap-4">
            <MenuLink
              href="/game/minigames"
              Icon={Gamepad2}
              title="행동력 충전소"
              hint="하루 1번 미니게임"
              face="from-amber-400 to-orange-500 border-orange-700/70"
              className={level >= EVOLUTION_LEVEL ? '' : 'col-span-2'}
            />
            {level >= EVOLUTION_LEVEL && (
              <MenuLink
                href="/game/room"
                Icon={Home}
                title="내 밤콩이 방"
                hint="꾸미기·상점"
                face="from-violet-400 to-fuchsia-500 border-purple-800/70"
              />
            )}
            <motion.button
              whileHover={{ y: -2 }}
              whileTap={{ y: 3 }}
              onClick={() => setIsRewardModalOpen(true)}
              className="col-span-2 relative flex items-center gap-3 px-4 py-3.5 rounded-[1.3rem] bg-gradient-to-b from-[#6b4423] to-[#4a2e15] border-b-[5px] border-[#2e1b0b] text-amber-300 shadow-lg text-left"
            >
              <span className="grid place-items-center w-10 h-10 rounded-full bg-amber-300/15 shrink-0">
                <Gift className="w-5 h-5" aria-hidden />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-black text-[15px] sm:text-base">{rewardButtonLabel(level)}</span>
                <span className="block text-[11px] sm:text-xs font-bold text-amber-200/70">어떤 보상이 기다리는지 확인해 보세요</span>
              </span>
              <ChevronRight className="w-5 h-5 opacity-70" aria-hidden />
              {isMaxLevel && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4" aria-hidden>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-red-500 border-2 border-white" />
                </span>
              )}
            </motion.button>
          </motion.nav>
        </div>
      </main>

      <RewardModal isOpen={isRewardModalOpen} onClose={() => setIsRewardModalOpen(false)} level={level} />
      <PerkModal perk={perkToShow} onClose={() => setPerkToShow(null)} />
      <EvolutionModal
        isOpen={isEvolutionModalOpen}
        onClose={() => setIsEvolutionModalOpen(false)}
        saveEvolution={saveEvolution}
      />
    </GameShell>
  );
}

/** 보상 버튼 문구: 다음 목표 레벨 */
function rewardButtonLabel(level: number): string {
  if (level < EVOLUTION_LEVEL) return `Lv.${EVOLUTION_LEVEL} 달성 보상`;
  if (level < TRANSCEND_LEVEL) return `Lv.${TRANSCEND_LEVEL} 달성 보상`;
  const next = LEVEL_PERKS.find((p) => p.level > level);
  return next ? `초월 보상 · 다음 Lv.${next.level} ${next.emoji}` : `Lv.${MAX_LEVEL} 모든 보상 달성 👑`;
}

const MotionLink = motion.create(Link);

function MenuLink({
  href, Icon, title, hint, face, className = '',
}: { href: string; Icon: LucideIcon; title: string; hint: string; face: string; className?: string }) {
  return (
    <MotionLink
      href={href}
      whileHover={{ y: -2 }}
      whileTap={{ y: 3 }}
      className={`group relative flex items-center gap-3 px-4 py-3.5 rounded-[1.3rem] bg-gradient-to-b ${face} border-b-[5px] text-white shadow-lg overflow-hidden ${className}`}
    >
      <span className="grid place-items-center w-10 h-10 rounded-full bg-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] shrink-0">
        <Icon className="w-5 h-5 transition-transform group-hover:rotate-12" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block font-black text-[15px] sm:text-base leading-tight [text-shadow:0_1px_0_rgba(0,0,0,0.15)]">{title}</span>
        <span className="block text-[11px] sm:text-xs font-bold text-white/80 truncate">{hint}</span>
      </span>
    </MotionLink>
  );
}
