// app/game/room/minigames/acorn-dodge/page.tsx
'use client';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Timer } from 'lucide-react';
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
const H = 600;
const GROUND_H = 34;
const PLAYER_SIZE = 72;
const PLAYER_Y = H - GROUND_H - PLAYER_SIZE + 6;
const HITBOX_SHRINK = 16; // 기존 난이도(48px 캐릭터, 6px 보정)와 비슷한 판정 폭
const KEY_SPEED = 10; // 키보드 이동 (px/프레임)
const POINTS_PER_SEC = 3;
const MAX_POINTS = SCORE_GAMES.acorn.maxPoints;

interface Acorn {
  x: number;
  y: number;
  speed: number;
  size: number;
  rot: number;
  spin: number;
}

/** 도토리: 몸통 + 깍정이(모자) + 꼭지 */
function drawAcorn(ctx: CanvasRenderingContext2D, a: Acorn) {
  const r = a.size / 2;
  ctx.save();
  ctx.translate(a.x + r, a.y + r);
  ctx.rotate(a.rot);

  const body = ctx.createLinearGradient(-r, 0, r, 0);
  body.addColorStop(0, '#d99a52');
  body.addColorStop(1, '#8a4f1d');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.2, r * 0.78, r * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.3, r * 0.05, r * 0.14, r * 0.3, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6b3f17';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.35, r * 0.95, r * 0.5, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,170,0.25)';
  ctx.lineWidth = 1.5;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * r * 0.32 - r * 0.2, -r * 0.75);
    ctx.lineTo(i * r * 0.32 + r * 0.2, -r * 0.35);
    ctx.stroke();
  }
  ctx.fillStyle = '#4a2b0f';
  ctx.fillRect(-r * 0.08, -r * 1.05, r * 0.16, r * 0.3);
  ctx.restore();
}

function drawGround(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, H - GROUND_H, 0, H);
  g.addColorStop(0, '#8fbf5a');
  g.addColorStop(0.25, '#6f9a43');
  g.addColorStop(1, '#5b7d35');
  ctx.fillStyle = g;
  ctx.fillRect(0, H - GROUND_H, W, GROUND_H);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  for (let x = 6; x < W; x += 22) ctx.fillRect(x, H - GROUND_H + 4, 10, 3);
}

export default function AcornDodgePage() {
  const { startScoreGame, finishScoreGame, acornPlays, isLoading, isEvolved, evolutionId } = useBamkongGrowth();
  const MAX_PLAYS = SCORE_GAMES.acorn.dailyLimit;
  const playsLeft = Math.max(0, MAX_PLAYS - acornPlays);

  const [phase, setPhase] = useState<ArcadePhase>('READY');
  const [countdown, setCountdown] = useState(COUNTDOWN_FROM);
  const [isStarting, setIsStarting] = useState(false);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [shake, setShake] = useState(false);
  const { best, submit: submitBest } = useBestRecord('acorn');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef<ArcadePhase>('READY');
  const sim = useRef({ x: W / 2 - PLAYER_SIZE / 2, targetX: W / 2 - PLAYER_SIZE / 2, ms: 0, spawnAcc: 0, acorns: [] as Acorn[], lastSec: -1 });
  const keys = useRef({ left: false, right: false });
  const onCrashRef = useRef<() => void>(() => {});
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const sprite = useSprite(isEvolved && evolutionId ? `/images/evolutions/final-${evolutionId}.png` : '/images/characters/level-10.png');

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

  // 충돌 처리: 포인트 정산 (계산식은 기존과 동일, 서버가 경과 시간 기준으로 다시 상한 적용)
  useEffect(() => {
    onCrashRef.current = async () => {
      const seconds = Math.floor(sim.current.ms / 1000);
      const calculated = Math.min(MAX_POINTS, Math.floor((sim.current.ms / 1000) * POINTS_PER_SEC));
      setShake(true);
      timersRef.current.push(setTimeout(() => setShake(false), 450));
      const isNewBest = submitBest(seconds);
      setResult({ label: '버틴 시간', value: seconds, unit: '초', points: calculated > 0 ? null : 0, isNewBest });
      setPhase('GAMEOVER');

      if (calculated > 0) {
        const awarded = await finishScoreGame('acorn', calculated);
        setResult((prev) => (prev ? { ...prev, points: awarded ?? 0 } : prev));
      }
    };
  }, [finishScoreGame, submitBest]);

  // 키보드 (← → / A D)
  useEffect(() => {
    const set = (e: KeyboardEvent, down: boolean) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.current.left = down;
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.current.right = down;
      else return;
      if (phaseRef.current === 'PLAYING') e.preventDefault();
    };
    const onDown = (e: KeyboardEvent) => set(e, true);
    const onUp = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // 렌더 루프 (진행 중에만 시뮬레이션, 그 외에는 캐릭터만 그림)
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

      if (playing) {
        s.ms += dt * FRAME_MS;
        const f = s.ms / FRAME_MS; // 60fps 기준 경과 프레임

        // 난이도: 시간이 지날수록 더 자주, 더 빠르게
        const spawnEvery = Math.max(5, 30 - Math.floor(f / 300));
        s.spawnAcc += dt;
        while (s.spawnAcc >= spawnEvery) {
          s.spawnAcc -= spawnEvery;
          const size = 26 + Math.random() * 10;
          s.acorns.push({
            x: Math.random() * (W - size),
            y: -size,
            speed: 3 + Math.random() * 4 + f / 1000,
            size,
            rot: Math.random() * Math.PI,
            spin: (Math.random() - 0.5) * 0.12,
          });
        }

        if (keys.current.left) s.targetX -= KEY_SPEED * dt;
        if (keys.current.right) s.targetX += KEY_SPEED * dt;
        s.targetX = Math.max(0, Math.min(W - PLAYER_SIZE, s.targetX));
        s.x += (s.targetX - s.x) * Math.min(1, 0.45 * dt);

        const sec = Math.floor(s.ms / 1000);
        if (sec !== s.lastSec && hudRef.current) {
          s.lastSec = sec;
          hudRef.current.textContent = `${sec}초`;
        }
      }

      // ---- 그리기 ----
      ctx.clearRect(0, 0, W, H);
      drawGround(ctx);

      // 그림자
      ctx.fillStyle = 'rgba(40,25,10,0.25)';
      ctx.beginPath();
      ctx.ellipse(s.x + PLAYER_SIZE / 2, H - GROUND_H + 2, PLAYER_SIZE * 0.38, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // 캐릭터 (움직이는 방향으로 살짝 기울기, 대기 중엔 둥실)
      const tilt = playing ? Math.max(-0.25, Math.min(0.25, (s.targetX - s.x) * 0.006)) : 0;
      const bob = playing ? 0 : Math.sin(now / 300) * 3;
      const img = sprite.current;
      ctx.save();
      ctx.translate(s.x + PLAYER_SIZE / 2, PLAYER_Y + PLAYER_SIZE / 2 + bob);
      ctx.rotate(tilt);
      if (img) ctx.drawImage(img, -PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE);
      else {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.roundRect(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE, 14);
        ctx.fill();
      }
      ctx.restore();

      // 도토리
      const px = s.x + HITBOX_SHRINK;
      const pw = PLAYER_SIZE - HITBOX_SHRINK * 2;
      const py = PLAYER_Y + HITBOX_SHRINK;
      const ph = PLAYER_SIZE - HITBOX_SHRINK * 1.5;
      for (let i = s.acorns.length - 1; i >= 0; i--) {
        const a = s.acorns[i];
        if (playing) {
          a.y += a.speed * dt;
          a.rot += a.spin * dt;
        }
        if (a.y > H) {
          s.acorns.splice(i, 1);
          continue;
        }
        drawAcorn(ctx, a);

        if (playing) {
          // 원(도토리) - 사각형(캐릭터) 충돌
          const r = a.size * 0.36;
          const cx = a.x + a.size / 2;
          const cy = a.y + a.size / 2;
          const nx = Math.max(px, Math.min(cx, px + pw));
          const ny = Math.max(py, Math.min(cy, py + ph));
          if ((cx - nx) ** 2 + (cy - ny) ** 2 < r * r) {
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
    const started = await startScoreGame('acorn'); // 서버에 시작 시각 기록
    setIsStarting(false);
    if (!started) return;

    const s = sim.current;
    s.ms = 0;
    s.spawnAcc = 0;
    s.acorns = [];
    s.lastSec = -1;
    s.x = s.targetX = W / 2 - PLAYER_SIZE / 2;
    if (hudRef.current) hudRef.current.textContent = '0초';
    setResult(null);

    // 3-2-1 카운트다운 후 시작
    setCountdown(COUNTDOWN_FROM);
    setPhase('COUNTDOWN');
    for (let i = 1; i <= COUNTDOWN_FROM; i++) {
      timersRef.current.push(setTimeout(() => setCountdown(COUNTDOWN_FROM - i), i * 700));
    }
    timersRef.current.push(setTimeout(() => setPhase('PLAYING'), COUNTDOWN_FROM * 700 + 350));
  };

  // 마우스·터치: 손가락/커서 위치로 이동
  const handlePointer = (e: PointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== 'PLAYING') return;
    const rect = e.currentTarget.getBoundingClientRect();
    sim.current.targetX = ((e.clientX - rect.left) / rect.width) * W - PLAYER_SIZE / 2;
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
      title="도토리 피하기"
      emoji="🌰"
      howTo={<>쏟아지는 도토리를 피해서 최대한 오래 버티세요!<br />마우스·손가락을 움직이거나 ← → 키로 이동해요.</>}
      pointRule={`버틴 1초마다 ${POINTS_PER_SEC}P · 최대 ${MAX_POINTS}P`}
      playsLeft={playsLeft}
      maxPlays={MAX_PLAYS}
      phase={phase}
      countdown={countdown}
      isStarting={isStarting}
      onStart={startGame}
      best={best}
      bestUnit="초"
      result={result}
      aspect="aspect-[4/3]"
      shake={shake}
      frameProps={{
        onPointerMove: handlePointer,
        onPointerDown: handlePointer,
        className: `bg-[url('/images/bg-mobile.jpg')] md:bg-[url('/images/bg-main.jpg')] bg-cover bg-center ${phase === 'PLAYING' ? 'cursor-none' : ''}`,
      }}
      hud={
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fffaf1]/90 border border-[#e8d5b5] font-black text-[#5c3a16] text-sm sm:text-base tabular-nums shadow">
          <Timer className="w-4 h-4 text-amber-600" aria-hidden />
          <span ref={hudRef}>0초</span>
        </span>
      }
    >
      {/* 배경 위 가독성용 오버레이 */}
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,244,220,0.25),rgba(255,244,220,0.55))]" />
      <canvas ref={canvasRef} className="relative block w-full h-full" />
    </ArcadeFrame>
  );
}
