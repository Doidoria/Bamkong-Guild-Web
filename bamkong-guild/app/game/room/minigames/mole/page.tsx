// app/game/room/minigames/mole/page.tsx
'use client';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Timer, Target } from 'lucide-react';
import { toast } from 'sonner';
import { useBamkongGrowth } from '@/app/game/hooks/useBamkongGrowth';
import { SCORE_GAMES, scoreDailyLimit } from '@/app/game/growthConfig';
import { getIsAdmin } from '@/app/game/actions';
import { resetGameUserScorePlays } from '@/app/admin/game/actions';
import GameShell, { PANEL } from '@/app/game/components/GameShell';
import {
  ArcadeFrame, COUNTDOWN_FROM,
  setupHiDpiCanvas, useArcadeBanner, useBestRecord,
  type ArcadePhase, type ArcadeResult,
} from '../arcadeKit';

const W = 800;
const H = 600;
const GAME_MS = 45_000;
const MAX_HEARTS = 3;
const SPRITE = 104;
const RISE_MS = 140;
const HIDE_MS = 160;
const POINTS = { normal: 2, gold: 5 } as const;
const MAX_POINTS = SCORE_GAMES.mole.maxPoints;
const CHARACTER_COUNT = 10;

/** 3×3 구멍 위치 (구멍 입구 중심) */
const HOLES = [175, 330, 485].flatMap((y) => [180, 400, 620].map((x) => ({ x, y })));

type MoleKind = 'normal' | 'gold' | 'burr';

interface Mole {
  hole: number;
  kind: MoleKind;
  /** level-N 이미지 번호 (밤송이는 무시) */
  look: number;
  bornAt: number;
  upMs: number;
  /** 잡힌 시각 (잡히면 바로 숨음) */
  hitAt: number | null;
}

interface Pop {
  text: string;
  x: number;
  y: number;
  born: number;
  color: string;
}

type EventType = 'gold' | 'burr' | 'fever';
const EVENTS: Record<EventType, { durationMs: number; text: string; sub: string }> = {
  gold: { durationMs: 3500, text: '✨ 황금 밤콩 타임!', sub: '황금 밤콩이 쏟아져요 (5P)' },
  burr: { durationMs: 4000, text: '⚠️ 밤송이 주의!', sub: '가시 밤송이를 누르면 하트가 줄어요' },
  fever: { durationMs: 4000, text: '🔥 피버 타임!', sub: '밤콩이가 한꺼번에 튀어나와요' },
};

// ───── 난이도 (경과 초 t 기준) ─────
const spawnGapMs = (t: number) => Math.max(380, 900 - t * 13);
const upTimeMs = (t: number) => Math.max(560, 1150 - t * 14);
const maxActive = (t: number) => (t < 12 ? 1 : t < 28 ? 2 : 3);
const burrChance = (t: number) => Math.min(0.28, 0.1 + t * 0.004);

/** 0 → 1 → 0 : 올라옴 / 대기 / 숨음 */
function moleHeight(m: Mole, now: number): number {
  if (m.hitAt !== null) return Math.max(0, 1 - (now - m.hitAt) / HIDE_MS);
  const age = now - m.bornAt;
  if (age < RISE_MS) return age / RISE_MS;
  if (age < RISE_MS + m.upMs) return 1;
  return Math.max(0, 1 - (age - RISE_MS - m.upMs) / HIDE_MS);
}

/** 가시 밤송이 */
function drawBurr(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#4d6b1f';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
    ctx.lineTo(Math.cos(a) * r * 1.18, Math.sin(a) * r * 1.18);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#a6c24a');
  g.addColorStop(1, '#5f7f25');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  ctx.fill();
  // 화난 눈
  ctx.strokeStyle = '#2f3d12';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.18);
  ctx.lineTo(-r * 0.12, -r * 0.05);
  ctx.moveTo(r * 0.42, -r * 0.18);
  ctx.lineTo(r * 0.12, -r * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#2f3d12';
  ctx.beginPath();
  ctx.arc(-r * 0.25, r * 0.1, r * 0.07, 0, Math.PI * 2);
  ctx.arc(r * 0.25, r * 0.1, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 정원 배경: 한 번만 그려 두고 재사용 */
function paintGarden(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const sky = ctx.createLinearGradient(0, 0, 0, 90);
  sky.addColorStop(0, '#bfe6fb');
  sky.addColorStop(1, '#e3f5ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 90);
  const grass = ctx.createLinearGradient(0, 70, 0, H);
  grass.addColorStop(0, '#a5d66d');
  grass.addColorStop(1, '#6f9a43');
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.moveTo(0, 90);
  for (let x = 0; x <= W; x += 40) ctx.quadraticCurveTo(x + 20, 70, x + 40, 90);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();
  // 꽃·풀 장식 (고정 패턴)
  for (let i = 0; i < 26; i++) {
    const x = (i * 157) % W;
    const y = 110 + ((i * 89) % (H - 130));
    if (HOLES.some((h) => Math.abs(h.x - x) < 90 && Math.abs(h.y - y) < 60)) continue;
    ctx.fillStyle = ['#fff6a8', '#ffc4d6', '#ffffff'][i % 3];
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 5, y + Math.sin(a) * 5, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

export default function MoleGamePage() {
  const { startScoreGame, finishScoreGame, scorePlays, isLoading, user, reload, level } = useBamkongGrowth();
  const MAX_PLAYS = scoreDailyLimit('mole', level);
  const playsLeft = Math.max(0, MAX_PLAYS - scorePlays.mole);

  const [phase, setPhase] = useState<ArcadePhase>('READY');
  const [countdown, setCountdown] = useState(COUNTDOWN_FROM);
  const [isStarting, setIsStarting] = useState(false);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [shake, setShake] = useState(false);
  const { best, submit: submitBest } = useBestRecord('mole');
  const { banner, show: showBanner, clear: clearBanner } = useArcadeBanner();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const heartRef = useRef<HTMLSpanElement>(null);
  const caughtRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef<ArcadePhase>('READY');
  const sim = useRef({
    startedAt: 0,
    moles: [] as Mole[],
    pops: [] as Pop[],
    nextSpawnAt: 0,
    hearts: MAX_HEARTS,
    caught: 0,
    points: 0,
    lastSec: -1,
    event: null as { type: EventType; endAt: number } | null,
    nextEventAt: 0,
    lastEvent: null as EventType | null,
    hurtAt: -1e9,
  });
  const spritesRef = useRef<(HTMLImageElement | null)[]>([]);
  const onEndRef = useRef<(reason: 'time' | 'hearts') => void>(() => {});
  const bannerRef = useRef(showBanner);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // 관리자 테스트 도구: 오늘 도전 횟수 초기화 (권한은 서버 액션에서 다시 검증)
  const [isAdmin, setIsAdmin] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  useEffect(() => {
    getIsAdmin().then(setIsAdmin).catch(() => setIsAdmin(false));
  }, []);
  const resetPlays = async () => {
    if (!user || isResetting) return;
    setIsResetting(true);
    try {
      const r = await resetGameUserScorePlays(user.id);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success('오늘 도전 횟수를 초기화했어요. (관리자)');
      reload();
    } finally {
      setIsResetting(false);
    }
  };

  // 튀어나오는 밤콩이들: 성장 단계 이미지 10종
  useEffect(() => {
    const imgs: HTMLImageElement[] = [];
    for (let i = 1; i <= CHARACTER_COUNT; i++) {
      const img = new Image();
      img.src = `/images/characters/level-${i}.png`;
      img.onload = () => { spritesRef.current[i] = img; };
      imgs.push(img);
    }
    return () => imgs.forEach((img) => { img.onload = null; });
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    bannerRef.current = showBanner;
  });

  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

  // 종료: 잡은 밤콩 기준 포인트 (서버가 경과 시간 기준으로 다시 상한 적용)
  useEffect(() => {
    onEndRef.current = async (reason) => {
      const s = sim.current;
      const calculated = Math.min(MAX_POINTS, s.points);
      if (reason === 'hearts') {
        setShake(true);
        timersRef.current.push(setTimeout(() => setShake(false), 450));
      }
      clearBanner();
      const isNewBest = submitBest(s.caught);
      setResult({ label: '잡은 밤콩', value: s.caught, unit: '마리', points: calculated > 0 ? null : 0, isNewBest });
      setPhase('GAMEOVER');

      if (calculated > 0) {
        const awarded = await finishScoreGame('mole', calculated);
        setResult((prev) => (prev ? { ...prev, points: awarded ?? 0 } : prev));
      }
    };
  }, [finishScoreGame, submitBest, clearBanner]);

  // 렌더 루프 (시간 기반: 주사율과 무관)
  useEffect(() => {
    const ctx = setupHiDpiCanvas(canvasRef.current, W, H);
    if (!ctx) return;
    const garden = paintGarden();
    let raf = 0;

    const spawn = (now: number, t: number, forceKind?: MoleKind) => {
      const s = sim.current;
      const busy = new Set(s.moles.map((m) => m.hole));
      const free = HOLES.map((_, i) => i).filter((i) => !busy.has(i));
      if (!free.length) return;
      const hole = free[Math.floor(Math.random() * free.length)];
      const ev = s.event?.type;
      const burrP = ev === 'burr' ? 0.5 : burrChance(t);
      const kind: MoleKind = forceKind
        ?? (ev === 'gold' ? 'gold' : Math.random() < burrP ? 'burr' : Math.random() < 0.06 ? 'gold' : 'normal');
      s.moles.push({
        hole, kind,
        look: 1 + Math.floor(Math.random() * CHARACTER_COUNT),
        bornAt: now,
        upMs: upTimeMs(t) * (kind === 'gold' ? 0.75 : 1),
        hitAt: null,
      });
    };

    const loop = (now: number) => {
      const s = sim.current;
      const playing = phaseRef.current === 'PLAYING';

      if (playing) {
        const elapsed = now - s.startedAt;
        const t = elapsed / 1000;

        // 남은 시간
        const left = Math.max(0, Math.ceil((GAME_MS - elapsed) / 1000));
        if (left !== s.lastSec) {
          s.lastSec = left;
          if (timeRef.current) timeRef.current.textContent = `${left}초`;
          if (left === 15 && !s.event) bannerRef.current('마지막 15초!', 'level', '밤콩이가 더 빨라져요', 1200);
        }
        if (elapsed >= GAME_MS) {
          phaseRef.current = 'GAMEOVER';
          onEndRef.current('time');
        }

        // 이벤트 (10초 이후, 직전과 다른 것)
        if (!s.event && elapsed >= s.nextEventAt && elapsed < GAME_MS - 5000) {
          const pool = (Object.keys(EVENTS) as EventType[]).filter((e) => e !== s.lastEvent);
          const type = pool[Math.floor(Math.random() * pool.length)];
          s.event = { type, endAt: elapsed + EVENTS[type].durationMs };
          s.lastEvent = type;
          bannerRef.current(EVENTS[type].text, type === 'burr' ? 'warn' : 'level', EVENTS[type].sub, 1600);
        }
        if (s.event && elapsed >= s.event.endAt) {
          s.event = null;
          s.nextEventAt = elapsed + 7000 + Math.random() * 4000;
        }

        // 등장
        if (now >= s.nextSpawnAt) {
          const fever = s.event?.type === 'fever';
          const limit = fever ? 5 : maxActive(t);
          const active = s.moles.filter((m) => m.hitAt === null).length;
          if (active < limit) {
            spawn(now, t);
            if (fever) spawn(now, t);
          }
          s.nextSpawnAt = now + spawnGapMs(t) * (fever ? 0.6 : 1);
        }
      }

      // 다 숨은 밤콩 정리
      s.moles = s.moles.filter((m) => moleHeight(m, now) > 0 || now - m.bornAt < RISE_MS);

      // ---- 그리기 ----
      ctx.drawImage(garden, 0, 0, W, H);

      const hurt = 1 - (now - s.hurtAt) / 400;

      HOLES.forEach((h, i) => {
        // 구멍 (뒤쪽)
        ctx.fillStyle = '#3d2a17';
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, 70, 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a1a0b';
        ctx.beginPath();
        ctx.ellipse(h.x, h.y + 3, 58, 17, 0, 0, Math.PI * 2);
        ctx.fill();

        // 튀어나온 밤콩 / 밤송이 (구멍 입구 위만 보이게 자름)
        const mole = s.moles.find((m) => m.hole === i);
        if (mole) {
          const k = moleHeight(mole, now);
          const rise = (SPRITE + 4) * k;
          ctx.save();
          ctx.beginPath();
          ctx.rect(h.x - SPRITE, h.y - SPRITE - 40, SPRITE * 2, SPRITE + 40);
          ctx.clip();
          const top = h.y + 6 - rise;
          if (mole.kind === 'burr') {
            drawBurr(ctx, h.x, top + SPRITE / 2, SPRITE * 0.38);
          } else {
            const img = spritesRef.current[mole.look];
            if (mole.kind === 'gold') {
              ctx.shadowColor = 'rgba(255,200,40,0.95)';
              ctx.shadowBlur = 26;
            }
            const squash = mole.hitAt !== null ? 0.85 : 1;
            if (img) {
              ctx.drawImage(img, h.x - (SPRITE / 2) / squash, top + SPRITE * (1 - squash), SPRITE / squash, SPRITE * squash);
            } else {
              ctx.fillStyle = '#f59e0b';
              ctx.beginPath();
              ctx.arc(h.x, top + SPRITE / 2, SPRITE * 0.4, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.shadowBlur = 0;
            if (mole.kind === 'gold') {
              ctx.font = '28px system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('👑', h.x, top + 6);
            }
          }
          ctx.restore();
        }

        // 구멍 앞쪽 흙더미 (밤콩 아랫부분을 가림)
        const g = ctx.createLinearGradient(0, h.y, 0, h.y + 34);
        g.addColorStop(0, '#9a6a3a');
        g.addColorStop(1, '#6b4422');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(h.x, h.y + 8, 76, 26, 0, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,230,190,0.25)';
        ctx.beginPath();
        ctx.ellipse(h.x, h.y + 10, 60, 6, 0, 0, Math.PI);
        ctx.fill();
      });

      // 점수 팝업
      for (let i = s.pops.length - 1; i >= 0; i--) {
        const p = s.pops[i];
        const age = (now - p.born) / 700;
        if (age >= 1) {
          s.pops.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = 1 - age;
        ctx.font = '900 30px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#fff';
        const y = p.y - age * 46;
        ctx.strokeText(p.text, p.x, y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, y);
        ctx.restore();
      }

      // 밤송이에 찔림: 붉은 테두리
      if (hurt > 0) {
        ctx.strokeStyle = `rgba(220,38,38,${hurt * 0.7})`;
        ctx.lineWidth = 24;
        ctx.strokeRect(0, 0, W, H);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isLoading]);

  const updateHud = () => {
    const s = sim.current;
    if (heartRef.current) heartRef.current.textContent = '❤️'.repeat(s.hearts) + '🤍'.repeat(MAX_HEARTS - s.hearts);
    if (caughtRef.current) caughtRef.current.textContent = `${s.caught}마리`;
  };

  // 탭: 가장 앞(아래쪽) 구멍부터 판정
  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== 'PLAYING' || e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const s = sim.current;
    const now = performance.now();

    const target = s.moles
      .filter((m) => m.hitAt === null && moleHeight(m, now) > 0.35)
      .sort((a, b) => HOLES[b.hole].y - HOLES[a.hole].y)
      .find((m) => {
        const h = HOLES[m.hole];
        const top = h.y + 6 - (SPRITE + 4) * moleHeight(m, now);
        // 손가락 크기를 고려해 판정을 조금 넉넉하게
        return Math.abs(x - h.x) < SPRITE * 0.55 && y > top - 14 && y < h.y + 30;
      });
    if (!target) return;

    target.hitAt = now;
    const h = HOLES[target.hole];
    if (target.kind === 'burr') {
      s.hearts -= 1;
      s.hurtAt = now;
      s.pops.push({ text: '앗 따가워!', x: h.x, y: h.y - 70, born: now, color: '#dc2626' });
      updateHud();
      if (s.hearts <= 0) {
        phaseRef.current = 'GAMEOVER';
        onEndRef.current('hearts');
      } else {
        setShake(true);
        timersRef.current.push(setTimeout(() => setShake(false), 300));
      }
      return;
    }
    const gain = POINTS[target.kind];
    s.points += gain;
    s.caught += 1;
    s.pops.push({
      text: target.kind === 'gold' ? `✨+${gain}` : `+${gain}`,
      x: h.x, y: h.y - 70, born: now,
      color: target.kind === 'gold' ? '#d97706' : '#16a34a',
    });
    updateHud();
  };

  const startGame = async () => {
    if (isStarting) return;
    if (playsLeft <= 0) {
      toast.error('오늘 도전 기회를 모두 소진했습니다! 내일 다시 도전해 주세요.');
      return;
    }
    setIsStarting(true);
    const started = await startScoreGame('mole'); // 서버에 시작 시각 기록
    setIsStarting(false);
    if (!started) return;

    const s = sim.current;
    s.moles = [];
    s.pops = [];
    s.hearts = MAX_HEARTS;
    s.caught = 0;
    s.points = 0;
    s.lastSec = -1;
    s.event = null;
    s.lastEvent = null;
    s.nextEventAt = 10_000;
    s.hurtAt = -1e9;
    if (timeRef.current) timeRef.current.textContent = `${GAME_MS / 1000}초`;
    updateHud();
    setResult(null);
    clearBanner();

    setCountdown(COUNTDOWN_FROM);
    setPhase('COUNTDOWN');
    for (let i = 1; i <= COUNTDOWN_FROM; i++) {
      timersRef.current.push(setTimeout(() => setCountdown(COUNTDOWN_FROM - i), i * 700));
    }
    timersRef.current.push(setTimeout(() => {
      const now = performance.now();
      s.startedAt = now;
      s.nextSpawnAt = now + 300;
      setPhase('PLAYING');
    }, COUNTDOWN_FROM * 700 + 350));
  };

  if (isLoading) {
    return (
      <GameShell backHref="/game/room/minigames" backLabel="게임 목록으로">
        <div className="flex-1 grid place-items-center">
          <div className={`${PANEL} px-8 py-6 font-black text-[#8a5a24]`}>게임 준비 중... 🌰</div>
        </div>
      </GameShell>
    );
  }

  return (
    <ArcadeFrame
      title="밤콩 두더지 잡기"
      emoji="🔨"
      howTo={<>구멍에서 쏙 튀어나오는 밤콩이를 재빨리 눌러 잡으세요!<br />{GAME_MS / 1000}초 동안 많이 잡을수록 좋아요.<br />가시 밤송이를 누르면 하트가 줄고, 하트가 다 떨어지면 끝나요.</>}
      pointRule={`밤콩 ${POINTS.normal}P · 황금 밤콩 ${POINTS.gold}P · 최대 ${MAX_POINTS}P`}
      playsLeft={playsLeft}
      maxPlays={MAX_PLAYS}
      phase={phase}
      countdown={countdown}
      isStarting={isStarting}
      onStart={startGame}
      best={best}
      bestUnit="마리"
      result={result}
      aspect="aspect-[4/3]"
      shake={shake}
      banner={banner}
      adminTool={isAdmin ? { label: '관리자 · 도전 횟수 초기화', onClick: resetPlays, busy: isResetting } : null}
      frameProps={{ onPointerDown: handlePointerDown, className: 'cursor-pointer' }}
      hud={
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fffaf1]/90 border border-[#e8d5b5] font-black text-[#5c3a16] text-sm sm:text-base tabular-nums shadow">
          <Timer className="w-4 h-4 text-amber-600" aria-hidden />
          <span ref={timeRef}>{GAME_MS / 1000}초</span>
          <span className="text-[#d6c19c]" aria-hidden>·</span>
          <Target className="w-4 h-4 text-emerald-600" aria-hidden />
          <span ref={caughtRef}>0마리</span>
          <span className="text-[#d6c19c]" aria-hidden>·</span>
          <span ref={heartRef} className="tracking-tighter text-xs sm:text-sm" aria-label="남은 하트">❤️❤️❤️</span>
        </span>
      }
    >
      <canvas ref={canvasRef} className="relative block w-full h-full" />
    </ArcadeFrame>
  );
}
