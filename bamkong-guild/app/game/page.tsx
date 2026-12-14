// app/game/page.tsx
'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import {
  ArrowLeft, Droplet, Sun, Heart, Sparkles, Zap, Gamepad2, Gift, Home, RefreshCcw,
  type LucideIcon,
} from 'lucide-react';
import { useBamkongGrowth } from './hooks/useBamkongGrowth';
import Leaderboard from './components/Leaderboard';
import RewardModal from './components/RewardModal';
import EvolutionModal from './components/EvolutionModal';
import { EVOLUTION_LEVEL, GROWTH_ACTIONS, MAX_LEVEL, type GrowthActionId } from './growthConfig';

type ActionType = GrowthActionId | 'none';

/** 버튼 모양만 정의. 경험치·비용은 growthConfig(서버와 공용)에서 가져옴 */
const ACTION_BUTTONS: readonly {
  id: GrowthActionId;
  label: string;
  Icon: LucideIcon;
  active: string;
  badge: string;
}[] = [
  { id: 'water', label: '물 주기', Icon: Droplet, active: 'bg-blue-50/80 hover:bg-blue-100 text-blue-600 border-blue-200', badge: 'border-blue-100' },
  { id: 'sun', label: '햇빛 쬐기', Icon: Sun, active: 'bg-orange-50/80 hover:bg-orange-100 text-orange-600 border-orange-200', badge: 'border-orange-100' },
  { id: 'fertilizer', label: '영양제', Icon: Heart, active: 'bg-pink-50/80 hover:bg-pink-100 text-pink-600 border-pink-200', badge: 'border-pink-100' },
];

const CHARACTER_ANIMATION: Record<ActionType, string> = {
  water: 'scale-90 translate-y-2',
  sun: 'scale-110 -translate-y-4 rotate-3',
  fertilizer: 'scale-125 -translate-y-8',
  none: 'scale-100 translate-y-0 animate-bounce-slow',
};

const ACTION_EFFECT_MS = 1500;
const BOX_LEVEL_START = 110; // 서버 gainExp의 랜덤 박스 지급 기준과 동일

function formatTime(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const s = (totalSeconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

/** 1~99레벨: 10레벨마다 외형 변경 (level-1 ~ level-10) */
function characterSrc(level: number) {
  return `/images/characters/level-${Math.min(Math.floor(level / 10) + 1, 10)}.png`;
}

export default function GamePage() {
  const {
    user, level, exp, maxExp, ap, MAX_AP, isLoading, loadError, reload, timeUntilNextAp,
    gainExp, saveEvolution, isEvolved, evolutionId,
  } = useBamkongGrowth();

  const [actionType, setActionType] = useState<ActionType>('none');
  const [showEvolutionEffect, setShowEvolutionEffect] = useState(false);
  const [displayLevel, setDisplayLevel] = useState(level);
  const [isRewardModalOpen, setIsRewardModalOpen] = useState(false);
  const [isEvolutionModalOpen, setIsEvolutionModalOpen] = useState(false);

  const prevLevelRef = useRef(level);
  const isInitialLoad = useRef(true);
  const actionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const evolveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
        }, ACTION_EFFECT_MS);
      } else {
        setDisplayLevel(level);
        confetti({ particleCount: 150, spread: 80, origin: { y: 0.5 }, colors: ['#f59e0b', '#fbbf24', '#d97706'] });
      }

      if (level >= BOX_LEVEL_START && level % 10 === 0) {
        toast.success(`Lv.${level} 달성! 랜덤 박스를 획득했어요 🎁`, { description: '내 밤콩이 방에서 열어볼 수 있어요.' });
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
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#faf8f5] flex items-center justify-center font-sans">
        <div className="text-lg sm:text-xl font-bold text-amber-700 animate-pulse">밤콩이 온실 입장 중... 🌰</div>
      </div>
    );
  }

  // 로드 실패: 기본값(Lv.1)을 진짜 데이터처럼 보여주지 않고 재시도 안내
  if (loadError || !user) {
    return (
      <div className="min-h-screen bg-[#faf8f5] flex flex-col items-center justify-center gap-4 font-sans px-6 text-center">
        <p className="text-lg sm:text-xl font-bold text-stone-700">게임 데이터를 불러오지 못했어요 😢</p>
        <p className="text-sm text-stone-500 break-keep">잠시 후 다시 시도해 주세요. 계속 안 되면 다시 로그인해 주세요.</p>
        <div className="flex gap-2">
          <button
            onClick={reload}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold shadow-sm transition-colors"
          >
            <RefreshCcw className="w-4 h-4" /> 다시 시도
          </button>
          <Link href="/" className="px-5 py-2.5 rounded-full bg-white border border-stone-200 text-stone-600 font-bold shadow-sm hover:bg-stone-50 transition-colors">
            메인으로
          </Link>
        </div>
      </div>
    );
  }

  const isMaxLevel = level >= MAX_LEVEL;
  const needsEvolution = level >= EVOLUTION_LEVEL && !isEvolved;
  const expPercent = Math.min(100, (exp / maxExp) * 100);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col font-sans selection:bg-amber-200 overflow-x-hidden relative text-stone-800">
      <div className="fixed inset-0 -z-20 bg-[url('/images/bg-mobile.jpg')] md:bg-[url('/images/bg-main.jpg')] bg-cover bg-top opacity-90" />

      <header className="absolute top-0 w-full z-50 p-4 sm:p-6 flex justify-between items-center">
        <Link href="/" className="group flex items-center gap-1.5 sm:gap-2 text-stone-600 hover:text-amber-800 font-bold bg-white/80 backdrop-blur-md px-4 sm:px-5 py-2 sm:py-2.5 rounded-full border border-stone-200 shadow-sm transition-all text-sm sm:text-base">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          <span className="hidden sm:inline">메인으로</span>
          <span className="sm:hidden">뒤로</span>
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2 bg-white/80 backdrop-blur-md pl-1.5 sm:pl-2 pr-3 sm:pr-4 py-1.5 rounded-full border border-stone-200 shadow-sm max-w-[160px] sm:max-w-none">
          {user.image ? (
            <img src={user.image} alt="" width={28} height={28} className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border border-stone-200 object-cover bg-stone-100 shrink-0" />
          ) : (
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-amber-100 flex items-center justify-center text-xs shrink-0">🌰</span>
          )}
          <span className="text-[13px] sm:text-[15px] font-bold text-stone-700 truncate">
            {user.guildNickname || user.name}님
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto flex flex-col lg:flex-row items-center justify-center gap-6 sm:gap-10 px-4 sm:px-6 pt-24 pb-8 z-10 lg:min-h-0">
        <div className="w-full flex flex-col items-center flex-1 relative z-10">

          {/* 상태창 */}
          <div className="w-full max-w-xl bg-white/90 backdrop-blur-lg border border-amber-200/50 p-5 sm:p-7 rounded-[2rem] sm:rounded-[2.5rem] shadow-xl mb-8 sm:mb-10 flex flex-col gap-4 sm:gap-5 transform-gpu relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-300 to-orange-400" />
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3 sm:gap-0">
              <div>
                <span className="text-amber-600 font-black text-xl sm:text-2xl md:text-3xl drop-shadow-sm tracking-tight">
                  {isMaxLevel ? `MAX Lv. ${MAX_LEVEL}` : `Lv. ${level}`}
                </span>
                <h2 className="text-stone-700 font-bold text-sm sm:text-lg mt-1">무럭무럭 자라는 밤콩</h2>
              </div>
              <div className="flex flex-col items-start sm:items-end gap-1.5 w-full sm:w-auto">
                <div className="flex items-center gap-1.5 bg-gradient-to-r from-amber-100 to-orange-100 px-3 sm:px-4 py-1.5 rounded-full border border-amber-300/50 shadow-sm w-full sm:w-auto justify-center">
                  <Zap className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${ap > 0 ? 'text-amber-600 fill-amber-300 animate-pulse' : 'text-stone-400'}`} />
                  <span className="text-xs sm:text-sm font-black text-amber-900">행동력 {ap}/{MAX_AP}</span>
                </div>
                {!isMaxLevel && (
                  <div className="text-stone-500 font-black text-xs sm:text-sm drop-shadow-sm w-full sm:w-auto text-right tabular-nums">
                    {exp} / {maxExp} EXP
                  </div>
                )}
              </div>
            </div>
            {!isMaxLevel && (
              <div
                role="progressbar"
                aria-label="경험치"
                aria-valuemin={0}
                aria-valuemax={maxExp}
                aria-valuenow={exp}
                className="w-full h-4 sm:h-6 bg-stone-200/50 rounded-full overflow-hidden shadow-inner border border-stone-300/30"
              >
                <div
                  className="h-full bg-gradient-to-r from-amber-400 via-orange-400 to-amber-400 bg-[length:200%_auto] animate-gradient transition-[width] duration-500 ease-out"
                  style={{ width: `${expPercent}%` }}
                />
              </div>
            )}
          </div>

          {/* 캐릭터 */}
          <div className="relative w-full max-w-[16rem] sm:max-w-sm aspect-square bg-white border border-amber-50 rounded-[2.5rem] sm:rounded-[3rem] shadow-xl flex flex-col items-center justify-center mb-8 sm:mb-10 overflow-hidden">
            <div className={`absolute inset-0 bg-amber-100/50 transition-opacity duration-300 ${actionType !== 'none' ? 'opacity-100' : 'opacity-0'}`} />
            <div className="absolute bottom-8 sm:bottom-12 w-2/3 h-4 sm:h-6 bg-black/5 rounded-[100%]" />

            {showEvolutionEffect && (
              <div className="absolute inset-0 z-40 flex items-center justify-center bg-white/50 backdrop-blur-[2px] animate-[fadeIn_0.2s_ease-out]">
                <p className="text-3xl sm:text-4xl md:text-5xl font-black text-amber-600 drop-shadow-md animate-[bounce_0.5s_ease-in-out_infinite]">성장중...</p>
              </div>
            )}

            {actionType === 'water' && (
              <div className="absolute top-4 right-6 sm:right-8 z-30 flex flex-col items-center animate-[fadeIn_0.2s_ease-out]">
                <img src="/images/water-can.png" alt="" className="w-14 h-14 sm:w-16 sm:h-16 md:w-20 md:h-20 object-contain drop-shadow-lg -rotate-48 scale-x-[-1] mb-1" />
                <div className="flex gap-1 text-blue-400 text-xs sm:text-sm md:text-base">
                  <span className="animate-[ping_0.8s_ease-in-out_infinite]">💧</span>
                  <span className="animate-[ping_0.8s_ease-in-out_infinite_100ms]">💧</span>
                </div>
              </div>
            )}
            {actionType === 'sun' && (
              <div className="absolute top-4 sm:top-6 left-1/2 -translate-x-1/2 z-30">
                <span className="text-5xl sm:text-6xl md:text-7xl drop-shadow-[0_0_40px_rgba(251,191,36,0.8)] inline-block animate-[spin_4s_linear_infinite]">☀️</span>
              </div>
            )}
            {actionType === 'fertilizer' && (
              <div className="absolute top-6 sm:top-8 left-1/2 -translate-x-1/2 z-30 animate-[fadeIn_0.2s_ease-out]">
                <img src="/images/fertilizer.png" alt="" className="w-14 h-14 sm:w-16 sm:h-16 md:w-20 md:h-20 object-contain drop-shadow-lg" />
              </div>
            )}
            <div className={`relative w-32 h-32 sm:w-40 sm:h-40 md:w-56 md:h-56 z-10 transition-transform duration-300 transform-gpu ${CHARACTER_ANIMATION[actionType]}`}>
              <img
                key={isEvolved && evolutionId ? `evo-${evolutionId}` : characterSrc(displayLevel)}
                src={isEvolved && evolutionId ? `/images/evolutions/final-${evolutionId}.png` : characterSrc(displayLevel)}
                alt={isEvolved ? '밤콩 최종 진화체' : '밤콩 캐릭터'}
                className="w-full h-full object-contain drop-shadow-lg animate-fade-in"
              />
            </div>
          </div>

          {/* 성장 버튼 */}
          {needsEvolution ? (
            <div className="flex w-full max-w-xl justify-center">
              <button onClick={() => setIsEvolutionModalOpen(true)} className="group relative w-full flex items-center justify-center gap-3 p-4 sm:p-5 rounded-[1.2rem] sm:rounded-[1.5rem] bg-gradient-to-r from-purple-500 via-fuchsia-500 to-pink-500 text-white shadow-[0_8px_0_0_#86198f,0_15px_20px_rgba(217,70,239,0.4)] hover:translate-y-1 active:translate-y-2 active:shadow-none transition-all duration-200 overflow-hidden">
                <Sparkles className="w-6 h-6 sm:w-8 sm:h-8 animate-pulse" />
                <span className="font-black text-lg sm:text-xl drop-shadow-md">밤콩이 최종 진화시키기</span>
                <div className="absolute inset-0 bg-white/20 -translate-x-full group-hover:animate-[shimmer_1s_infinite]" />
              </button>
            </div>
          ) : (
            <div className="flex w-full max-w-xl justify-center gap-2 sm:gap-3 md:gap-5">
              {ACTION_BUTTONS.map(({ id, label, Icon, active, badge }) => {
                const { exp: gain, cost } = GROWTH_ACTIONS[id];
                const disabled = ap < cost || isMaxLevel;
                return (
                  <button
                    key={id}
                    onClick={() => handleAction(id)}
                    disabled={disabled}
                    aria-label={`${label}: 행동력 ${cost} 사용, 경험치 ${gain} 획득`}
                    className={`group relative flex-1 flex flex-col items-center justify-center gap-1 sm:gap-2 p-3 sm:p-4 md:p-5 rounded-[1.2rem] sm:rounded-[1.5rem] shadow-md border-2 transition-all overflow-hidden touch-manipulation select-none ${disabled ? 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed opacity-80' : `${active} backdrop-blur-sm hover:-translate-y-1`}`}
                  >
                    <div className={`absolute top-1.5 right-1.5 sm:top-2 sm:right-2 flex items-center gap-0.5 bg-white/90 px-1.5 sm:px-2 py-0.5 rounded-full border ${badge} text-[9px] sm:text-[11px] font-black shadow-sm`}>
                      <Zap className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-500 fill-amber-300" /> {cost}
                    </div>
                    <Icon className={`w-6 h-6 sm:w-8 sm:h-8 ${disabled ? '' : 'group-active:scale-75 transition-transform'}`} />
                    <span className="font-black text-xs sm:text-sm tracking-tighter">{label} (+{gain})</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* AP 충전 타이머 */}
          {ap < MAX_AP && !isMaxLevel && (
            <p className="mt-5 sm:mt-6 text-stone-600 font-bold text-xs sm:text-sm bg-white/80 backdrop-blur-md px-4 sm:px-6 py-2 sm:py-2.5 rounded-full border border-amber-200 shadow-sm flex items-center justify-center gap-1.5 sm:gap-2 break-keep text-center w-fit mx-auto">
              ⏳ 다음 행동력 1 충전까지
              <span className="text-amber-600 bg-amber-100/50 px-1.5 sm:px-2 py-0.5 rounded-md tabular-nums">{formatTime(timeUntilNextAp)}</span>
              남았어요!
            </p>
          )}
        </div>

        <div className="w-full max-w-xl lg:w-[400px] flex flex-col gap-4 sm:gap-6 shrink-0 relative z-10 mt-4 lg:mt-0 lg:max-h-full lg:min-h-0">
          <Leaderboard myId={user.id} />
          <div className="flex w-full gap-3 sm:gap-4">
            <Link
              href="/game/minigames"
              className="group relative flex-1 flex flex-col items-center justify-center gap-1.5 sm:gap-2 p-3 sm:p-4 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-[1.2rem] sm:rounded-[1.5rem] shadow-[0_6px_0_0_#92400e,0_10px_15px_rgba(245,158,11,0.3)] sm:shadow-[0_8px_0_0_#92400e,0_15px_20px_rgba(245,158,11,0.3)] hover:translate-y-1 active:translate-y-2 active:shadow-none transition-all duration-200 border border-orange-400/50"
            >
              <div className="absolute -top-3 sm:-top-4 left-1/2 -translate-x-1/2 w-max bg-white text-orange-600 px-2 sm:px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-black shadow-md border border-orange-200 animate-bounce">
                행동력이 부족하다면?
              </div>
              <Gamepad2 className="w-6 h-6 sm:w-7 sm:h-7 group-hover:rotate-12 transition-transform" />
              <span className="font-black text-sm sm:text-base drop-shadow-sm leading-tight text-center break-keep">
                {level < EVOLUTION_LEVEL ? '미니게임 하기' : '미니게임'}
              </span>
            </Link>

            {/* 100레벨 이상 해금 */}
            {level >= EVOLUTION_LEVEL && (
              <Link
                href="/game/room"
                className="group relative flex-1 flex flex-col items-center justify-center gap-1.5 sm:gap-2 p-3 sm:p-4 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-[1.2rem] sm:rounded-[1.5rem] shadow-[0_6px_0_0_#86198f,0_10px_15px_rgba(217,70,239,0.3)] sm:shadow-[0_8px_0_0_#86198f,0_15px_20px_rgba(217,70,239,0.3)] hover:translate-y-1 active:translate-y-2 active:shadow-none transition-all duration-200 border border-pink-400/50 overflow-hidden"
              >
                <div className="absolute inset-0 bg-white/20 -translate-x-full group-hover:animate-[shimmer_1s_infinite]" />
                <Home className="w-6 h-6 sm:w-7 sm:h-7 group-hover:-translate-y-1 transition-transform" />
                <span className="font-black text-sm sm:text-base drop-shadow-sm leading-tight text-center break-keep">
                  내 밤콩이 방
                </span>
              </Link>
            )}
          </div>

          <button onClick={() => setIsRewardModalOpen(true)} className="group relative w-full flex items-center justify-center gap-2 sm:gap-3 p-3 sm:p-4 bg-gradient-to-r from-stone-700 to-stone-800 text-amber-400 rounded-[1.2rem] sm:rounded-[1.5rem] shadow-[0_6px_0_0_#44403c,0_10px_15px_rgba(0,0,0,0.2)] sm:shadow-[0_8px_0_0_#44403c,0_15px_20px_rgba(0,0,0,0.2)] hover:shadow-[0_4px_0_0_#44403c,0_5px_10px_rgba(0,0,0,0.2)] hover:translate-y-1 active:translate-y-2 active:shadow-none transition-all duration-200 border border-stone-600">
            <Gift className="w-5 h-5 sm:w-7 sm:h-7 group-hover:-rotate-12 transition-transform" />
            <span className="font-black text-base sm:text-lg drop-shadow-sm">
              Lv.{level >= EVOLUTION_LEVEL ? MAX_LEVEL : EVOLUTION_LEVEL} 달성 보상 확인
            </span>
            {isMaxLevel && (
              <span className="absolute -top-1.5 -right-1.5 sm:-top-2 sm:-right-2 flex h-4 w-4 sm:h-5 sm:w-5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-4 w-4 sm:h-5 sm:w-5 bg-red-500 border-2 border-white shadow-sm" />
              </span>
            )}
          </button>
        </div>
      </main>

      <RewardModal isOpen={isRewardModalOpen} onClose={() => setIsRewardModalOpen(false)} level={level} />
      <EvolutionModal
        isOpen={isEvolutionModalOpen}
        onClose={() => setIsEvolutionModalOpen(false)}
        saveEvolution={saveEvolution}
      />
    </div>
  );
}
