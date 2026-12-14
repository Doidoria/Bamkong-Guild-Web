// app/game/room/minigames/dash/page.tsx
'use client';
import { useEffect, useRef, useState } from 'react';
import { Footprints } from 'lucide-react';
import { toast } from 'sonner';
import { useBamkongGrowth } from '@/app/game/hooks/useBamkongGrowth';
import { SCORE_GAMES } from '@/app/game/growthConfig';
import GameShell, { PANEL } from '@/app/game/components/GameShell';
import {
  ArcadeFrame, COUNTDOWN_FROM, FRAME_MS, MAX_DT,
  setupHiDpiCanvas, useBestRecord, useSprite,
  type ArcadePhase, type ArcadeResult,
} from '../arcadeKit';

const W = 800;
const H = 400;
const GROUND_Y = 330; // 땅 윗면
const PLAYER_SIZE = 64;
const PLAYER_X = 110;
const HITBOX_SHRINK = 12;
// 물리 값은 60fps 1프레임 기준 (dt로 보정)
const GRAVITY = 0.5;
const JUMP_POWER = -11;
const JUMP_BUFFER_MS = 120; // 착지 직전에 누른 점프도 인정
const FRAMES_PER_METER = 5;
const METERS_PER_POINT = 20;
const MAX_POINTS = SCORE_GAMES.dash.maxPoints;

interface Obstacle {
  x: number;
  w: number;
  h: number;
  kind: 'rock' | 'stump';
}

function drawHills(ctx: CanvasRenderingContext2D, offset: number, baseY: number, amp: number, freq: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 20) {
    const t = (x + offset) * freq;
    ctx.lineTo(x, baseY - Math.sin(t) * amp - Math.sin(t * 2.3 + 1) * amp * 0.35);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx: CanvasRenderingContext2D, offset: number) {
  ctx.fillStyle = '#7da74a';
  ctx.fillRect(0, GROUND_Y, W, 10);
  const g = ctx.createLinearGradient(0, GROUND_Y + 10, 0, H);
  g.addColorStop(0, '#9b6a3a');
  g.addColorStop(1, '#6e4724');
  ctx.fillStyle = g;
  ctx.fillRect(0, GROUND_Y + 10, W, H - GROUND_Y - 10);
  // 흘러가는 흙 무늬 (속도감)
  ctx.fillStyle = 'rgba(255,230,190,0.18)';
  const step = 46;
  const shift = offset % step;
  for (let x = -shift; x < W; x += step) {
    ctx.fillRect(x, GROUND_Y + 26, 18, 4);
    ctx.fillRect(x + 22, GROUND_Y + 48, 12, 3);
  }
  ctx.fillStyle = '#a3cc6a';
  for (let x = -((offset * 1) % 14); x < W; x += 14) ctx.fillRect(x, GROUND_Y - 3, 6, 4);
}

function drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle) {
  const y = GROUND_Y - o.h;
  if (o.kind === 'rock') {
    const g = ctx.createLinearGradient(0, y, 0, GROUND_Y);
    g.addColorStop(0, '#b8b1a6');
    g.addColorStop(1, '#7b746a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(o.x, GROUND_Y);
    ctx.quadraticCurveTo(o.x - 2, y + o.h * 0.3, o.x + o.w * 0.35, y);
    ctx.quadraticCurveTo(o.x + o.w * 0.8, y - 2, o.x + o.w, y + o.h * 0.45);
    ctx.lineTo(o.x + o.w, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(o.x + o.w * 0.3, y + 5, o.w * 0.25, 3);
  } else {
    // 나무 그루터기
    ctx.fillStyle = '#7a4a22';
    ctx.beginPath();
    ctx.roundRect(o.x, y + 6, o.w, o.h - 6, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    for (let i = 1; i < 4; i++) ctx.fillRect(o.x + (o.w / 4) * i - 1, y + 12, 2, o.h - 16);
    ctx.fillStyle = '#e8c08a';
    ctx.beginPath();
    ctx.ellipse(o.x + o.w / 2, y + 7, o.w / 2, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b8864f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(o.x + o.w / 2, y + 7, o.w / 4, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7da74a';
    ctx.beginPath();
    ctx.ellipse(o.x + o.w * 0.2, y + 3, 6, 4, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export default function BamkongDashPage() {
  const { startScoreGame, finishScoreGame, dashPlays, isLoading, isEvolved, evolutionId } = useBamkongGrowth();
  const MAX_PLAYS = SCORE_GAMES.dash.dailyLimit;
  const playsLeft = Math.max(0, MAX_PLAYS - dashPlays);

  const [phase, setPhase] = useState<ArcadePhase>('READY');
  const [countdown, setCountdown] = useState(COUNTDOWN_FROM);
  const [isStarting, setIsStarting] = useState(false);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [shake, setShake] = useState(false);
  const { best, submit: submitBest } = useBestRecord('dash');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef<ArcadePhase>('READY');
  const sim = useRef({
    frames: 0, scroll: 0, y: GROUND_Y - PLAYER_SIZE, vy: 0, grounded: true, squash: 0,
    jumpQueuedAt: -Infinity, nextSpawn: 100, obstacles: [] as Obstacle[], lastMeter: -1,
  });
  const onCrashRef = useRef<() => void>(() => {});
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const sprite = useSprite(isEvolved && evolutionId ? `/images/evolutions/final-${evolutionId}.png` : '/images/characters/level-10.png');

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

  const requestJump = () => {
    if (phaseRef.current === 'PLAYING') sim.current.jumpQueuedAt = performance.now();
  };

  // 충돌 처리: 포인트 정산 (계산식은 기존과 동일, 서버가 경과 시간 기준으로 다시 상한 적용)
  useEffect(() => {
    onCrashRef.current = async () => {
      const meters = Math.floor(sim.current.frames / FRAMES_PER_METER);
      const calculated = Math.min(MAX_POINTS, Math.floor(meters / METERS_PER_POINT));
      setShake(true);
      timersRef.current.push(setTimeout(() => setShake(false), 450));
      const isNewBest = submitBest(meters);
      setResult({ label: '달린 거리', value: meters, unit: 'm', points: null, isNewBest });
      setPhase('GAMEOVER');

      const awarded = await finishScoreGame('dash', calculated);
      setResult((prev) => (prev ? { ...prev, points: awarded ?? 0 } : prev));
    };
  }, [finishScoreGame, submitBest]);

  // 키보드: Space / ↑ / W
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.code !== 'ArrowUp' && e.code !== 'KeyW') return;
      if (phaseRef.current !== 'PLAYING') return;
      e.preventDefault(); // 스페이스로 페이지가 스크롤되지 않게
      sim.current.jumpQueuedAt = performance.now();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 렌더 루프
  useEffect(() => {
    const ctx = setupHiDpiCanvas(canvasRef.current, W, H);
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(MAX_DT, (now - last) / FRAME_MS);
      last = now;
      const s = sim.current;
      const playing = phaseRef.current === 'PLAYING';
      const speed = 5 + Math.floor(s.frames / 800);

      if (playing) {
        s.frames += dt;
        s.scroll += speed * dt;

        // 장애물 생성
        if (s.frames >= s.nextSpawn) {
          const isLarge = Math.random() > 0.8;
          s.obstacles.push(isLarge ? { x: W, w: 44, h: 50, kind: 'stump' } : { x: W, w: 36, h: 32, kind: 'rock' });
          const minGap = Math.max(60, 120 - Math.floor(s.frames / 100));
          s.nextSpawn = s.frames + minGap + Math.random() * 40;
        }

        // 점프 (버퍼 안에 누른 입력이면 착지하자마자 점프)
        if (s.grounded && now - s.jumpQueuedAt < JUMP_BUFFER_MS) {
          s.vy = JUMP_POWER;
          s.grounded = false;
          s.jumpQueuedAt = -Infinity;
        }
        s.vy += GRAVITY * dt;
        s.y += s.vy * dt;
        if (s.y >= GROUND_Y - PLAYER_SIZE) {
          if (!s.grounded) s.squash = 1;
          s.y = GROUND_Y - PLAYER_SIZE;
          s.vy = 0;
          s.grounded = true;
        }

        const meter = Math.floor(s.frames / FRAMES_PER_METER);
        if (meter !== s.lastMeter && hudRef.current) {
          s.lastMeter = meter;
          hudRef.current.textContent = `${meter}m`;
        }
      } else if (phaseRef.current !== 'GAMEOVER') {
        s.scroll += 1.2 * dt; // 대기 중에도 배경이 천천히 흐름
      }
      s.squash = Math.max(0, s.squash - 0.12 * dt);

      // ---- 그리기 ----
      ctx.clearRect(0, 0, W, H);
      drawHills(ctx, s.scroll * 0.15, 250, 26, 0.008, 'rgba(160,190,120,0.55)');
      drawHills(ctx, s.scroll * 0.4, 300, 18, 0.014, 'rgba(120,160,80,0.75)');
      drawGround(ctx, s.scroll);

      // 그림자 (높이 뛸수록 작게)
      const air = (GROUND_Y - PLAYER_SIZE - s.y) / 120;
      ctx.fillStyle = `rgba(40,25,10,${0.28 - air * 0.15})`;
      ctx.beginPath();
      ctx.ellipse(PLAYER_X + PLAYER_SIZE / 2, GROUND_Y + 2, PLAYER_SIZE * 0.36 * (1 - air * 0.35), 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // 캐릭터: 달릴 땐 통통, 공중에선 기울기, 착지 순간 찌그러짐
      const runBob = s.grounded && playing ? Math.abs(Math.sin(s.scroll * 0.09)) * -4 : 0;
      const idleBob = !playing ? Math.sin(now / 300) * 2 : 0;
      const rot = s.grounded ? (playing ? Math.sin(s.scroll * 0.09) * 0.05 : 0) : Math.max(-0.3, Math.min(0.3, s.vy * 0.03));
      const sx = 1 + s.squash * 0.15;
      const sy = 1 - s.squash * 0.15;
      const img = sprite.current;
      ctx.save();
      ctx.translate(PLAYER_X + PLAYER_SIZE / 2, s.y + PLAYER_SIZE + runBob + idleBob);
      ctx.rotate(rot);
      ctx.scale(sx, sy);
      if (img) ctx.drawImage(img, -PLAYER_SIZE / 2, -PLAYER_SIZE, PLAYER_SIZE, PLAYER_SIZE);
      else {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.roundRect(-PLAYER_SIZE / 2, -PLAYER_SIZE, PLAYER_SIZE, PLAYER_SIZE, 12);
        ctx.fill();
      }
      ctx.restore();

      // 장애물 이동·충돌
      const px = PLAYER_X + HITBOX_SHRINK;
      const pw = PLAYER_SIZE - HITBOX_SHRINK * 2;
      const py = s.y + HITBOX_SHRINK;
      const ph = PLAYER_SIZE - HITBOX_SHRINK;
      for (let i = s.obstacles.length - 1; i >= 0; i--) {
        const o = s.obstacles[i];
        if (playing) o.x -= speed * dt;
        if (o.x + o.w < 0) {
          s.obstacles.splice(i, 1);
          continue;
        }
        drawObstacle(ctx, o);

        if (playing) {
          const shrink = 4;
          const oy = GROUND_Y - o.h;
          if (px < o.x + o.w - shrink && px + pw > o.x + shrink && py < GROUND_Y && py + ph > oy + shrink) {
            phaseRef.current = 'GAMEOVER';
            onCrashRef.current();
            break;
          }
        }
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sprite, isLoading]);

  const startGame = async () => {
    if (isStarting) return;
    if (playsLeft <= 0) {
      toast.error('오늘 도전 기회를 모두 소진했습니다! 내일 다시 도전해 주세요.');
      return;
    }
    setIsStarting(true);
    const started = await startScoreGame('dash');
    setIsStarting(false);
    if (!started) return;

    const s = sim.current;
    s.frames = 0;
    s.obstacles = [];
    s.nextSpawn = 100;
    s.y = GROUND_Y - PLAYER_SIZE;
    s.vy = 0;
    s.grounded = true;
    s.squash = 0;
    s.jumpQueuedAt = -Infinity;
    s.lastMeter = -1;
    if (hudRef.current) hudRef.current.textContent = '0m';
    setResult(null);

    setCountdown(COUNTDOWN_FROM);
    setPhase('COUNTDOWN');
    for (let i = 1; i <= COUNTDOWN_FROM; i++) {
      timersRef.current.push(setTimeout(() => setCountdown(COUNTDOWN_FROM - i), i * 700));
    }
    timersRef.current.push(setTimeout(() => setPhase('PLAYING'), COUNTDOWN_FROM * 700 + 350));
  };

  if (isLoading) {
    return (
      <GameShell backHref="/game/room/minigames" backLabel="게임 목록으로">
        <div className="flex-1 grid place-items-center">
          <div className={`${PANEL} px-8 py-6 font-black text-[#8a5a24]`}>게임 준비 중... 🏃</div>
        </div>
      </GameShell>
    );
  }

  return (
    <ArcadeFrame
      title="달려라 밤콩!"
      emoji="🏃"
      howTo={<>바위와 그루터기를 뛰어넘으며 최대한 멀리 달리세요!<br />화면을 누르거나 Space · ↑ 키로 점프해요.</>}
      pointRule={`${METERS_PER_POINT}m마다 1P · 최대 ${MAX_POINTS}P`}
      playsLeft={playsLeft}
      maxPlays={MAX_PLAYS}
      phase={phase}
      countdown={countdown}
      isStarting={isStarting}
      onStart={startGame}
      best={best}
      bestUnit="m"
      result={result}
      aspect="aspect-[2/1]"
      shake={shake}
      frameProps={{
        onPointerDown: requestJump,
        className: 'cursor-pointer bg-[linear-gradient(180deg,#ffe9bf_0%,#fff4dc_55%,#f3e3c0_100%)]',
      }}
      hud={
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fffaf1]/90 border border-[#e8d5b5] font-black text-[#5c3a16] text-sm sm:text-base tabular-nums shadow">
          <Footprints className="w-4 h-4 text-amber-600" aria-hidden />
          <span ref={hudRef}>0m</span>
        </span>
      }
    >
      {/* 해 */}
      <div aria-hidden className="absolute top-[10%] right-[12%] w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[radial-gradient(circle,#fff6d5_0%,#ffd77a_55%,rgba(255,200,90,0)_72%)]" />
      <canvas ref={canvasRef} className="relative block w-full h-full" />
    </ArcadeFrame>
  );
}
