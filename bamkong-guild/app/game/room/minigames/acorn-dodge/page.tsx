// app/game/room/minigames/acorn-dodge/page.tsx
'use client';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Timer, Gauge } from 'lucide-react';
import { toast } from 'sonner';
import { useBamkongGrowth } from '@/app/game/hooks/useBamkongGrowth';
import { SCORE_GAMES, auraTierFor, scoreDailyLimit } from '@/app/game/growthConfig';
import { getIsAdmin } from '@/app/game/actions';
import { resetGameUserScorePlays } from '@/app/admin/game/actions';
import GameShell, { PANEL } from '@/app/game/components/GameShell';
import {
  ArcadeFrame, COUNTDOWN_FROM, FRAME_MS, MAX_DT,
  drawCharacterAura, setupHiDpiCanvas, useArcadeBanner, useBestRecord, useSprite,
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

// ───── 난이도 ─────
/** 이 시간(초)마다 단계 상승 */
const LEVEL_EVERY_SEC = 15;
/** 이벤트 경고 후 실제 시작까지 */
const EVENT_WARNING_MS = 1200;

/** t초에 도토리 생성 간격(프레임): 22 → 약 70초에 최소 4 */
const spawnEvery = (t: number) => Math.max(4, 22 - t * 0.25);
/** t초에 도토리 낙하 속도(px/프레임) */
const fallSpeed = (t: number) => 4 + Math.random() * 3 + t * 0.06;
/** 30초부터 일부 도토리가 내 위치를 노림 (가만히 서 있으면 못 버팀). 최대 35% */
const aimedChance = (t: number) => (t < 30 ? 0 : Math.min(0.35, 0.1 + (t - 30) * 0.006));
/** 다음 이벤트까지 간격(ms): 14초 → 최소 6초 */
const eventGapMs = (t: number) => Math.max(6000, 14000 - t * 80) + Math.random() * 3000;

type EventType = 'shower' | 'wind' | 'giant' | 'wall' | 'dark';

/** 이벤트별 등장 시점(초)·지속 시간·배너 문구 */
const EVENTS: Record<EventType, { unlockAt: number; durationMs: number; text: string; sub: string }> = {
  shower: { unlockAt: 10, durationMs: 4000, text: '🌰 도토리 소나기!', sub: '잠시 동안 도토리가 쏟아져요' },
  giant: { unlockAt: 15, durationMs: 2500, text: '⚠️ 거대 도토리 낙하!', sub: '바닥의 그림자를 피하세요' },
  wind: { unlockAt: 20, durationMs: 5000, text: '💨 돌풍 주의!', sub: '도토리가 옆으로 휩쓸려요' },
  wall: { unlockAt: 30, durationMs: 3500, text: '🧱 도토리 벽!', sub: '틈은 딱 하나!' },
  dark: { unlockAt: 45, durationMs: 5000, text: '🌙 어둠이 내려와요', sub: '내 주변만 보여요' },
};

interface Acorn {
  x: number;
  y: number;
  vx: number;
  speed: number;
  size: number;
  rot: number;
  spin: number;
}

interface ActiveEvent {
  type: EventType;
  startAt: number; // ms (경고 끝)
  endAt: number;
  /** 바람 방향 -1/1, 거대 도토리 x, 벽 틈 위치 */
  dir: number;
  targetX: number;
  gapStart: number;
  fired: boolean;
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
  const { startScoreGame, finishScoreGame, acornPlays, isLoading, isEvolved, skinId, user, reload, level } = useBamkongGrowth();
  const MAX_PLAYS = scoreDailyLimit('acorn', level);
  const aura = auraTierFor(level);
  const playsLeft = Math.max(0, MAX_PLAYS - acornPlays);

  const [phase, setPhase] = useState<ArcadePhase>('READY');
  const [countdown, setCountdown] = useState(COUNTDOWN_FROM);
  const [isStarting, setIsStarting] = useState(false);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [shake, setShake] = useState(false);
  const { best, submit: submitBest } = useBestRecord('acorn');
  const { banner, show: showBanner, clear: clearBanner } = useArcadeBanner();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLSpanElement>(null);
  const levelRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef<ArcadePhase>('READY');
  const sim = useRef({
    x: W / 2 - PLAYER_SIZE / 2, targetX: W / 2 - PLAYER_SIZE / 2, ms: 0, spawnAcc: 0,
    acorns: [] as Acorn[], lastSec: -1, level: 1,
    event: null as ActiveEvent | null, nextEventAt: 8000, lastEvent: null as EventType | null,
  });
  const keys = useRef({ left: false, right: false });
  const onCrashRef = useRef<() => void>(() => {});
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

  const sprite = useSprite(isEvolved && skinId ? `/images/evolutions/final-${skinId}.png` : '/images/characters/level-10.png');

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    bannerRef.current = showBanner;
  });

  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

  // 충돌 처리: 포인트 정산 (계산식은 기존과 동일, 서버가 경과 시간 기준으로 다시 상한 적용)
  useEffect(() => {
    onCrashRef.current = async () => {
      const seconds = Math.floor(sim.current.ms / 1000);
      const calculated = Math.min(MAX_POINTS, Math.floor((sim.current.ms / 1000) * POINTS_PER_SEC));
      setShake(true);
      timersRef.current.push(setTimeout(() => setShake(false), 450));
      clearBanner();
      const isNewBest = submitBest(seconds);
      setResult({ label: '버틴 시간', value: seconds, unit: '초', points: calculated > 0 ? null : 0, isNewBest });
      setPhase('GAMEOVER');

      if (calculated > 0) {
        const awarded = await finishScoreGame('acorn', calculated);
        setResult((prev) => (prev ? { ...prev, points: awarded ?? 0 } : prev));
      }
    };
  }, [finishScoreGame, submitBest, clearBanner]);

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

    const spawn = (x: number, size: number, speed: number, vx = 0) => {
      sim.current.acorns.push({ x, y: -size, vx, speed, size, rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 0.12 });
    };

    /** 이벤트 고르기: 해금된 것 중 직전과 다른 것 */
    const pickEvent = (t: number): EventType | null => {
      const pool = (Object.keys(EVENTS) as EventType[]).filter((e) => t >= EVENTS[e].unlockAt && e !== sim.current.lastEvent);
      return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
    };

    const loop = (now: number) => {
      const dt = Math.min(MAX_DT, (now - last) / FRAME_MS);
      last = now;
      const s = sim.current;
      const playing = phaseRef.current === 'PLAYING';
      const t = s.ms / 1000;
      const ev = s.event;
      const evActive = ev && s.ms >= ev.startAt;

      if (playing) {
        s.ms += dt * FRAME_MS;

        // ── 단계 상승 ──
        const level = 1 + Math.floor(t / LEVEL_EVERY_SEC);
        if (level !== s.level) {
          s.level = level;
          if (levelRef.current) levelRef.current.textContent = `Lv.${level}`;
          if (!s.event) bannerRef.current(`Lv.${level} 난이도 상승!`, 'level', '도토리가 더 빠르고 많아져요', 1400);
        }

        // ── 이벤트 스케줄 ──
        if (!s.event && s.ms >= s.nextEventAt) {
          const type = pickEvent(t);
          if (type) {
            const cfg = EVENTS[type];
            const startAt = s.ms + EVENT_WARNING_MS;
            s.event = {
              type, startAt, endAt: startAt + cfg.durationMs,
              dir: Math.random() < 0.5 ? -1 : 1,
              targetX: s.x + PLAYER_SIZE / 2, // 거대 도토리는 경고 시점의 내 위치를 노림
              gapStart: 1 + Math.floor(Math.random() * 12),
              fired: false,
            };
            s.lastEvent = type;
            bannerRef.current(cfg.text, 'warn', cfg.sub, EVENT_WARNING_MS + 900);
          } else {
            s.nextEventAt = s.ms + 3000;
          }
        }
        if (s.event && s.ms >= s.event.endAt) {
          s.event = null;
          s.nextEventAt = s.ms + eventGapMs(t);
        }

        // ── 일반 도토리 ──
        const isWall = ev?.type === 'wall';
        const wallPause = isWall && !ev.fired; // 벽 경고 중엔 일반 도토리 멈춤 (틈이 보이게)
        const rate = evActive && ev.type === 'shower' ? 0.35 : isWall ? 2 : 1; // 소나기는 3배, 벽이 떨어지는 동안은 절반
        const every = spawnEvery(t) * rate;
        s.spawnAcc += dt;
        while (s.spawnAcc >= every) {
          s.spawnAcc -= every;
          if (wallPause) continue;
          // 20초 이후 가끔 큰 도토리
          const big = t > 20 && Math.random() < Math.min(0.25, (t - 20) * 0.005);
          const size = (26 + Math.random() * 10) * (big ? 1.6 : 1);
          const aimed = Math.random() < aimedChance(t);
          const x = aimed
            ? s.x + PLAYER_SIZE / 2 - size / 2 + (Math.random() - 0.5) * 120 // 내 위치 ±60px
            : Math.random() * (W - size);
          spawn(Math.max(0, Math.min(W - size, x)), size, fallSpeed(t) * (big ? 0.85 : 1));
        }

        // ── 즉발 이벤트 (경고가 끝나는 순간 1회) ──
        if (evActive && !ev.fired) {
          ev.fired = true;
          if (ev.type === 'giant') {
            const size = 120;
            spawn(Math.max(0, Math.min(W - size, ev.targetX - size / 2)), size, 5 + t * 0.03);
          } else if (ev.type === 'wall') {
            // 50px 간격 16칸 중 3칸(150px)만 비움
            const speed = 4.5 + t * 0.03;
            for (let i = 0; i < 16; i++) {
              if (i >= ev.gapStart && i < ev.gapStart + 3) continue;
              spawn(i * 50 + 4, 40, speed);
            }
          }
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

      // 경고 표시: 거대 도토리 착지 지점 그림자 / 벽의 틈 위치
      if (playing && ev && !ev.fired) {
        const k = 1 - Math.max(0, ev.startAt - s.ms) / EVENT_WARNING_MS; // 0 → 1
        if (ev.type === 'giant') {
          ctx.fillStyle = `rgba(180,30,30,${0.15 + 0.25 * k})`;
          ctx.beginPath();
          ctx.ellipse(ev.targetX, H - GROUND_H + 4, 30 + 40 * k, 10, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (ev.type === 'wall') {
          ctx.fillStyle = 'rgba(80,160,60,0.35)';
          ctx.fillRect(ev.gapStart * 50, 0, 150, 10);
        }
      }

      // 그림자
      ctx.fillStyle = 'rgba(40,25,10,0.25)';
      ctx.beginPath();
      ctx.ellipse(s.x + PLAYER_SIZE / 2, H - GROUND_H + 2, PLAYER_SIZE * 0.38, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // 캐릭터 (움직이는 방향으로 살짝 기울기, 대기 중엔 둥실)
      const tilt = playing ? Math.max(-0.25, Math.min(0.25, (s.targetX - s.x) * 0.006)) : 0;
      const bob = playing ? 0 : Math.sin(now / 300) * 3;
      const img = sprite.current;
      const auraX = s.x + PLAYER_SIZE / 2;
      const auraY = PLAYER_Y + PLAYER_SIZE / 2 + bob;
      drawCharacterAura(ctx, auraX, auraY, PLAYER_SIZE, aura, now, 'back');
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
      drawCharacterAura(ctx, auraX, auraY, PLAYER_SIZE, aura, now, 'front');

      // 도토리 이동·충돌
      const windVx = playing && evActive && ev.type === 'wind' ? ev.dir * (2 + t * 0.015) : 0;
      const px = s.x + HITBOX_SHRINK;
      const pw = PLAYER_SIZE - HITBOX_SHRINK * 2;
      const py = PLAYER_Y + HITBOX_SHRINK;
      const ph = PLAYER_SIZE - HITBOX_SHRINK * 1.5;
      for (let i = s.acorns.length - 1; i >= 0; i--) {
        const a = s.acorns[i];
        if (playing) {
          a.vx += (windVx - a.vx) * 0.05 * dt; // 바람은 서서히 반영
          a.x += a.vx * dt;
          a.y += a.speed * dt;
          a.rot += (a.spin + a.vx * 0.01) * dt;
        }
        if (a.y > H || a.x < -a.size * 2 || a.x > W + a.size) {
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

      // 바람 줄기
      if (windVx) {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 7; i++) {
          const y = ((i * 97 + now * 0.05) % (H - 80)) + 20;
          const x = ((i * 173 + now * 0.6 * Math.sign(windVx)) % (W + 200) + W + 200) % (W + 200) - 100;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 60 * Math.sign(windVx), y);
          ctx.stroke();
        }
      }

      // 어둠: 내 주변만 밝게
      if (playing && evActive && ev.type === 'dark') {
        const fade = Math.min(1, (s.ms - ev.startAt) / 400, (ev.endAt - s.ms) / 400);
        const cx = s.x + PLAYER_SIZE / 2;
        const cy = PLAYER_Y + PLAYER_SIZE / 2;
        const g = ctx.createRadialGradient(cx, cy, 110, cx, cy, 250);
        g.addColorStop(0, 'rgba(20,12,5,0)');
        g.addColorStop(1, `rgba(20,12,5,${0.9 * fade})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sprite, isLoading, aura]);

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
    s.level = 1;
    s.event = null;
    s.lastEvent = null;
    s.nextEventAt = 8000;
    s.x = s.targetX = W / 2 - PLAYER_SIZE / 2;
    if (hudRef.current) hudRef.current.textContent = '0초';
    if (levelRef.current) levelRef.current.textContent = 'Lv.1';
    setResult(null);
    clearBanner();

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
      howTo={<>쏟아지는 도토리를 피해서 최대한 오래 버티세요!<br />마우스·손가락을 움직이거나 ← → 키로 이동해요.<br />오래 버틸수록 빨라지고, 소나기·돌풍·거대 도토리 같은 이벤트가 찾아와요!</>}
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
      banner={banner}
      adminTool={isAdmin ? { label: '관리자 · 도전 횟수 초기화', onClick: resetPlays, busy: isResetting } : null}
      frameProps={{
        onPointerMove: handlePointer,
        onPointerDown: handlePointer,
        className: `bg-[url('/images/bg-mobile.jpg')] md:bg-[url('/images/bg-main.jpg')] bg-cover bg-center ${phase === 'PLAYING' ? 'cursor-none' : ''}`,
      }}
      hud={
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fffaf1]/90 border border-[#e8d5b5] font-black text-[#5c3a16] text-sm sm:text-base tabular-nums shadow">
          <Timer className="w-4 h-4 text-amber-600" aria-hidden />
          <span ref={hudRef}>0초</span>
          <span className="text-[#d6c19c]" aria-hidden>·</span>
          <Gauge className="w-4 h-4 text-rose-500" aria-hidden />
          <span ref={levelRef}>Lv.1</span>
        </span>
      }
    >
      {/* 배경 위 가독성용 오버레이 */}
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,244,220,0.25),rgba(255,244,220,0.55))]" />
      <canvas ref={canvasRef} className="relative block w-full h-full" />
    </ArcadeFrame>
  );
}
