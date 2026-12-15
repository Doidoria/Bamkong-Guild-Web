// app/game/room/minigames/arcadeKit.tsx
'use client';
import { useEffect, useRef, useState, type ReactNode, type RefObject, type HTMLAttributes } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, RotateCcw, Trophy, Loader2, Ticket, ShieldAlert } from 'lucide-react';
import GameShell, { PANEL, PILL } from '@/app/game/components/GameShell';
import type { AuraTier } from '@/app/game/growthConfig';

export type ArcadePhase = 'READY' | 'COUNTDOWN' | 'PLAYING' | 'GAMEOVER';

/** 60fps 기준 1프레임(ms). 물리·속도 값은 이 단위로 작성하고 dt로 보정 → 주사율과 무관하게 같은 속도 */
export const FRAME_MS = 1000 / 60;
/** 탭 전환 등으로 프레임이 크게 밀려도 한 번에 너무 많이 진행되지 않도록 제한 */
export const MAX_DT = 3;
export const COUNTDOWN_FROM = 3;

/**
 * devicePixelRatio 반영해서 레티나에서도 선명하게. 그리기는 논리 좌표(width×height) 그대로 사용.
 * 캔버스는 로딩이 끝난 뒤에 마운트되므로, 렌더 루프 effect 안에서 호출
 */
export function setupHiDpiCanvas(canvas: HTMLCanvasElement | null, width: number, height: number) {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/**
 * 초월 보상 오라를 캔버스에 그림 (Lv.220 반딧불 / 250 별빛 / 290 무지개)
 * back: 캐릭터 뒤(무지개 고리), front: 캐릭터 앞(반딧불·반짝이). 캐릭터를 그리기 전·후에 각각 호출
 */
export function drawCharacterAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  tier: AuraTier,
  now: number,
  layer: 'back' | 'front',
) {
  if (tier === 0) return;
  ctx.save();
  if (layer === 'back') {
    if (tier >= 3) {
      const hue = (now / 12) % 360;
      const g = ctx.createRadialGradient(cx, cy, size * 0.25, cx, cy, size * 0.75);
      g.addColorStop(0, `hsla(${hue},90%,70%,0)`);
      g.addColorStop(0.7, `hsla(${(hue + 60) % 360},90%,70%,0.35)`);
      g.addColorStop(1, `hsla(${(hue + 120) % 360},90%,70%,0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 반딧불: 캐릭터 주변을 천천히 맴돎
  for (let i = 0; i < 5; i++) {
    const a = now / 1400 + (i / 5) * Math.PI * 2;
    const r = size * (0.55 + 0.08 * Math.sin(now / 500 + i));
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r * 0.6 - size * 0.05;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 7);
    const color = tier >= 3 ? `hsla(${(now / 10 + i * 70) % 360},95%,70%,` : 'rgba(255,230,120,';
    glow.addColorStop(0, `${color}0.95)`);
    glow.addColorStop(1, `${color}0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // 별빛: 몸 위에서 반짝이는 십자 별
  if (tier >= 2) {
    ctx.fillStyle = '#fffbe6';
    for (let i = 0; i < 4; i++) {
      const tw = (Math.sin(now / 260 + i * 1.7) + 1) / 2;
      if (tw < 0.35) continue;
      const x = cx + Math.cos(i * 1.9) * size * 0.32;
      const y = cy + Math.sin(i * 2.3) * size * 0.32;
      const r = 2 + tw * 4;
      ctx.globalAlpha = tw;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.3, y - r * 0.3);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x + r * 0.3, y + r * 0.3);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r * 0.3, y + r * 0.3);
      ctx.lineTo(x - r, y);
      ctx.lineTo(x - r * 0.3, y - r * 0.3);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/** 캔버스에 그릴 이미지를 한 번만 로드 */
export function useSprite(src: string): RefObject<HTMLImageElement | null> {
  const ref = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    const img = new Image();
    img.src = src;
    img.onload = () => { ref.current = img; };
    return () => { img.onload = null; };
  }, [src]);
  return ref;
}

/** 내 최고 기록 (이 브라우저에만 저장되는 편의 기능, 서버 점수와 무관) */
export function useBestRecord(key: string) {
  const storageKey = `bamkong:best:${key}`;
  // 로딩 화면(isLoading) 동안엔 렌더하지 않으므로 초기값을 클라이언트에서 읽어도 하이드레이션 문제 없음
  const [best, setBest] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    try {
      return Number(window.localStorage.getItem(storageKey)) || 0;
    } catch {
      return 0;
    }
  });

  /** 기록 제출 → 신기록이면 true */
  const submit = (value: number): boolean => {
    if (value <= best) return false;
    setBest(value);
    try {
      window.localStorage.setItem(storageKey, String(value));
    } catch {
      /* 저장 불가 환경(시크릿 모드 등)은 무시 */
    }
    return true;
  };

  return { best, submit };
}

/** 게임 중 이벤트 경고/단계 상승 배너 */
export interface ArcadeBanner {
  id: number;
  text: string;
  sub?: string;
  tone: 'warn' | 'level';
}

/** 배너 상태: 일정 시간 뒤 자동으로 사라짐 (이벤트는 몇 초에 한 번이라 setState로 충분) */
export function useArcadeBanner() {
  const [banner, setBanner] = useState<ArcadeBanner | null>(null);
  const idRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const show = (text: string, tone: ArcadeBanner['tone'], sub?: string, ms = 1800) => {
    const id = ++idRef.current;
    setBanner({ id, text, sub, tone });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms);
  };
  const clear = () => setBanner(null);

  return { banner, show, clear };
}

export interface ArcadeResult {
  /** 예: '버틴 시간' */
  label: string;
  value: number;
  unit: string;
  /** null = 서버 정산 중 */
  points: number | null;
  isNewBest: boolean;
}

interface ArcadeFrameProps {
  title: string;
  emoji: string;
  howTo: ReactNode;
  pointRule: string;
  playsLeft: number;
  maxPlays: number;
  phase: ArcadePhase;
  countdown: number;
  isStarting: boolean;
  onStart: () => void;
  best: number;
  bestUnit: string;
  result: ArcadeResult | null;
  /** 캔버스 위 HUD (진행 중에만 표시) */
  hud: ReactNode;
  /** 예: 'aspect-[4/3]' */
  aspect: string;
  /** 세로형 게임처럼 너무 커지지 않게 액자 최대 너비 제한 (예: 'max-w-[480px]') */
  frameMaxWidth?: string;
  /** 충돌 순간 흔들림 */
  shake: boolean;
  banner?: ArcadeBanner | null;
  /** 관리자에게만: 시작/결과 카드 하단 테스트 도구 */
  adminTool?: { label: string; onClick: () => void; busy?: boolean } | null;
  frameProps?: HTMLAttributes<HTMLDivElement>;
  children: ReactNode;
}

const START_BUTTON =
  'inline-flex items-center justify-center gap-2 px-8 sm:px-10 py-3.5 rounded-2xl font-black text-lg sm:text-xl text-white bg-gradient-to-b from-amber-400 to-orange-500 border-b-[6px] border-orange-700/80 shadow-[0_14px_24px_-10px_rgba(194,65,12,0.7)] [text-shadow:0_1px_0_rgba(124,45,18,0.35)] hover:brightness-105 active:translate-y-[3px] active:border-b-[3px] transition-all disabled:opacity-60';

/** 오락실 점수 게임 공통 화면 틀 */
export function ArcadeFrame({
  title, emoji, howTo, pointRule, playsLeft, maxPlays, phase, countdown, isStarting, onStart,
  best, bestUnit, result, hud, aspect, frameMaxWidth, shake, banner, adminTool, frameProps, children,
}: ArcadeFrameProps) {
  const noPlays = playsLeft <= 0;
  const showCard = phase === 'READY' || phase === 'GAMEOVER';

  const card = (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 340, damping: 26 }}
      className={`${PANEL} w-full max-w-sm px-5 py-5 sm:px-7 sm:py-6 flex flex-col items-center text-center gap-3 sm:gap-4`}
    >
      {phase === 'READY' || !result ? (
        <>
          <span className="text-5xl sm:text-6xl drop-shadow-[0_6px_6px_rgba(92,58,22,0.3)]" aria-hidden>{emoji}</span>
          <div>
            <h2 className="text-2xl sm:text-3xl font-black">{title}</h2>
            <p className="mt-2 text-xs sm:text-sm font-bold text-[#8a6a45] break-keep leading-relaxed">{howTo}</p>
          </div>
          <p className="w-full rounded-2xl bg-[#fbf1de] border border-[#efdfc2] px-3 py-2 text-xs sm:text-[13px] font-black text-amber-800 break-keep">{pointRule}</p>
          {best > 0 && (
            <p className="inline-flex items-center gap-1 text-xs font-black text-[#8a6a45]">
              <Trophy className="w-3.5 h-3.5 text-amber-500" aria-hidden /> 내 최고 기록 {best}{bestUnit}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="text-sm font-black text-rose-600 tracking-widest">GAME OVER</p>
          {result.isNewBest && (
            <motion.span
              initial={{ scale: 0, rotate: -8 }}
              animate={{ scale: 1, rotate: -4 }}
              transition={{ type: 'spring', stiffness: 400, damping: 14, delay: 0.15 }}
              className="px-3 py-1 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-white text-xs font-black shadow-[0_3px_0_#b45309]"
            >
              🏆 최고 기록 갱신!
            </motion.span>
          )}
          <div className="w-full grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-white border border-[#efe2c9] py-3">
              <p className="text-[11px] sm:text-xs font-bold text-[#a8865c]">{result.label}</p>
              <p className="text-2xl sm:text-3xl font-black tabular-nums">
                {result.value}<span className="text-sm text-[#a8865c] ml-0.5">{result.unit}</span>
              </p>
            </div>
            <div className="rounded-2xl bg-gradient-to-b from-amber-50 to-amber-100 border border-amber-300 py-3">
              <p className="text-[11px] sm:text-xs font-bold text-amber-700">획득 포인트</p>
              <p className="text-2xl sm:text-3xl font-black text-amber-700 tabular-nums">
                {result.points === null ? <Loader2 className="inline w-6 h-6 animate-spin" aria-label="정산 중" /> : `+${result.points}`}
                {result.points !== null && <span className="text-sm ml-0.5">P</span>}
              </p>
            </div>
          </div>
          {best > 0 && (
            <p className="text-xs font-black text-[#8a6a45]">내 최고 기록 {best}{bestUnit}</p>
          )}
        </>
      )}

      {noPlays ? (
        <p className="w-full rounded-2xl bg-rose-50 border border-rose-200 px-3 py-2.5 text-sm font-black text-rose-700 break-keep">
          오늘의 도전 기회를 모두 사용했어요. 내일 다시 만나요!
        </p>
      ) : (
        <button onClick={onStart} disabled={isStarting} className={START_BUTTON}>
          {isStarting ? (
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden />
          ) : phase === 'READY' ? (
            <Play className="w-5 h-5 fill-white" aria-hidden />
          ) : (
            <RotateCcw className="w-5 h-5" aria-hidden />
          )}
          {phase === 'READY' ? '게임 시작' : '다시 도전'}
          <span className="text-xs font-bold text-white/80">({playsLeft}회 남음)</span>
        </button>
      )}
      {adminTool && (
        <button
          onClick={adminTool.onClick}
          disabled={adminTool.busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-dashed border-rose-300 bg-rose-50 text-rose-700 text-xs font-black hover:bg-rose-100 transition-colors disabled:opacity-50"
        >
          <ShieldAlert className="w-3.5 h-3.5" aria-hidden />
          {adminTool.busy ? '초기화 중...' : adminTool.label}
        </button>
      )}
    </motion.div>
  );

  return (
    <GameShell
      backHref="/game/room/minigames"
      backLabel="게임 목록으로"
      backLabelShort="목록으로"
      backDisabled={phase === 'PLAYING' || phase === 'COUNTDOWN'}
      headerRight={
        <div className={PILL} aria-label={`오늘 남은 도전 ${playsLeft}회`}>
          <Ticket className="w-4 h-4 text-amber-600" aria-hidden />
          <span className="hidden sm:inline">남은 도전</span>
          <span className={`tabular-nums ${noPlays ? 'text-rose-600' : ''}`}>{playsLeft}/{maxPlays}</span>
        </div>
      }
    >
      <main className="flex-1 w-full max-w-[880px] mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-10 flex flex-col items-center">
        <h1 className="sr-only">{title}</h1>

        {/* 나무 액자 */}
        <motion.div
          animate={shake ? { x: [0, -10, 9, -6, 4, 0] } : { x: 0 }}
          transition={{ duration: 0.4 }}
          className={`w-full ${frameMaxWidth ?? ''} p-2 sm:p-3 rounded-[1.75rem] bg-gradient-to-b from-[#8a5a24] to-[#5c3a16] shadow-[0_24px_48px_-20px_rgba(42,26,11,0.8)]`}
        >
          <div
            {...frameProps}
            className={`relative w-full ${aspect} rounded-[1.25rem] overflow-hidden border-2 border-[#3d2a17]/40 select-none touch-none ${frameProps?.className ?? ''}`}
          >
            {children}

            {/* HUD */}
            {phase === 'PLAYING' && (
              <div className="absolute top-2.5 inset-x-2.5 sm:top-3 sm:inset-x-3 flex justify-between items-start pointer-events-none">
                {hud}
                {best > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fffaf1]/85 border border-[#e8d5b5] text-[11px] sm:text-xs font-black text-[#8a6a45] tabular-nums">
                    <Trophy className="w-3.5 h-3.5 text-amber-500" aria-hidden /> 최고 {best}{bestUnit}
                  </span>
                )}
              </div>
            )}

            {/* 이벤트 경고 / 단계 상승 배너 */}
            <AnimatePresence>
              {phase === 'PLAYING' && banner && (
                <motion.div
                  key={banner.id}
                  initial={{ opacity: 0, y: -12, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                  className="absolute top-12 sm:top-16 inset-x-0 flex justify-center pointer-events-none"
                  role="status"
                >
                  <div
                    className={`px-4 sm:px-5 py-1.5 sm:py-2 rounded-2xl text-center border-b-4 shadow-lg ${
                      banner.tone === 'warn'
                        ? 'bg-gradient-to-b from-rose-500 to-red-600 border-red-800/80 text-white'
                        : 'bg-gradient-to-b from-amber-300 to-amber-500 border-amber-700/70 text-[#4a2b0f]'
                    }`}
                  >
                    <p className="text-sm sm:text-lg font-black leading-tight">{banner.text}</p>
                    {banner.sub && <p className="text-[10px] sm:text-xs font-bold opacity-90">{banner.sub}</p>}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 카운트다운 */}
            <AnimatePresence>
              {phase === 'COUNTDOWN' && (
                <motion.div
                  key={countdown}
                  initial={{ opacity: 0, scale: 1.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6 }}
                  transition={{ duration: 0.35 }}
                  className="absolute inset-0 grid place-items-center pointer-events-none"
                  aria-live="assertive"
                >
                  <span className="text-7xl sm:text-8xl font-black text-white [text-shadow:0_6px_0_#b45309,0_10px_30px_rgba(0,0,0,0.4)]">
                    {countdown > 0 ? countdown : 'GO!'}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 시작 / 결과 카드: 화면이 넓으면 게임 위에 겹쳐서 */}
            <AnimatePresence>
              {showCard && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 hidden sm:grid place-items-center p-6 bg-[#2a1a0b]/45 backdrop-blur-[2px] overflow-y-auto"
                  // 결과 카드 위 클릭이 게임 조작(점프 등)으로 전달되지 않게
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  {card}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* 좁은 화면: 게임 화면이 낮아서 카드가 잘리므로 아래에 따로 표시 */}
        {showCard && <div className="sm:hidden w-full flex justify-center mt-4">{card}</div>}
      </main>
    </GameShell>
  );
}
