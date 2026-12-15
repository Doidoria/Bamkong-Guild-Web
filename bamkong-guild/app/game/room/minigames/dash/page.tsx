// app/game/room/minigames/dash/page.tsx
'use client';
import { useEffect, useRef, useState } from 'react';
import { Footprints, Gauge } from 'lucide-react';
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
const H = 400;
const GROUND_Y = 330; // 땅 윗면
const PLAYER_SIZE = 64;
const PLAYER_X = 110;
const HITBOX_SHRINK = 12;
// 물리 값은 60fps 1프레임 기준 (dt로 보정)
const GRAVITY = 0.5;
const JUMP_POWER = -11;
const LOW_GRAVITY = 0.3;
const LOW_GRAVITY_JUMP = -9;
const JUMP_BUFFER_MS = 120; // 착지 직전에 누른 점프도 인정
const FRAMES_PER_METER = 5;
const METERS_PER_POINT = 20;
const MAX_POINTS = SCORE_GAMES.dash.maxPoints;

// ───── 난이도 ─────
const LEVEL_EVERY_SEC = 15;
const EVENT_WARNING_MS = 1200;
/** t초의 기본 달리기 속도 (px/프레임): 6 → 약 90초에 최대 15 */
const runSpeed = (t: number) => Math.min(15, 6 + t * 0.1);
/** 다음 장애물까지 간격(프레임). 점프 체공(약 44프레임)보다 짧아지지 않게 최소 48 */
const spawnGap = (t: number) => Math.max(48, 95 - t * 0.9) + Math.random() * 30;
const eventGapMs = (t: number) => Math.max(6500, 15000 - t * 70) + Math.random() * 3000;

type ObstacleKind = 'rock' | 'rocks' | 'stump' | 'tall' | 'bee';

/** 장애물별 크기·등장 시점(초)·출현 가중치 */
const OBSTACLES: Record<ObstacleKind, { w: number; h: number; unlockAt: number; weight: number }> = {
  rock: { w: 36, h: 32, unlockAt: 0, weight: 1 },
  stump: { w: 44, h: 50, unlockAt: 0, weight: 0.3 },
  rocks: { w: 76, h: 30, unlockAt: 15, weight: 0.35 }, // 연속 바위: 길게 점프
  bee: { w: 38, h: 30, unlockAt: 25, weight: 0.35 }, // 머리 위를 나는 벌: 점프하면 부딪힘
  tall: { w: 40, h: 74, unlockAt: 40, weight: 0.3 }, // 키 큰 그루터기: 끝까지 높이 뛰어야 함
};
/** 벌이 나는 높이 (달리는 중엔 머리 위로 지나감) */
const BEE_TOP = GROUND_Y - 128;

type EventType = 'burst' | 'rush' | 'lowgrav' | 'fog';
const EVENTS: Record<EventType, { unlockAt: number; durationMs: number; text: string; sub: string }> = {
  burst: { unlockAt: 12, durationMs: 5000, text: '⚡ 질주 구간!', sub: '속도가 확 빨라져요' },
  rush: { unlockAt: 18, durationMs: 3500, text: '🪨 장애물 러시!', sub: '장애물이 연달아 나와요' },
  lowgrav: { unlockAt: 25, durationMs: 6000, text: '🎈 저중력 구역', sub: '점프가 둥실둥실 길어져요' },
  fog: { unlockAt: 35, durationMs: 6000, text: '🌫️ 짙은 안개', sub: '앞이 잘 안 보여요' },
};

interface Obstacle {
  x: number;
  y: number; // 윗면
  w: number;
  h: number;
  kind: ObstacleKind;
  seed: number;
}

interface ActiveEvent {
  type: EventType;
  startAt: number; // ms (경고 끝)
  endAt: number;
  fired: boolean;
}

function pickObstacle(t: number): ObstacleKind {
  const pool = (Object.keys(OBSTACLES) as ObstacleKind[]).filter((k) => t >= OBSTACLES[k].unlockAt);
  const total = pool.reduce((sum, k) => sum + OBSTACLES[k].weight, 0);
  let r = Math.random() * total;
  for (const k of pool) {
    r -= OBSTACLES[k].weight;
    if (r <= 0) return k;
  }
  return 'rock';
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

function drawRock(ctx: CanvasRenderingContext2D, x: number, w: number, h: number) {
  const y = GROUND_Y - h;
  const g = ctx.createLinearGradient(0, y, 0, GROUND_Y);
  g.addColorStop(0, '#b8b1a6');
  g.addColorStop(1, '#7b746a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x, GROUND_Y);
  ctx.quadraticCurveTo(x - 2, y + h * 0.3, x + w * 0.35, y);
  ctx.quadraticCurveTo(x + w * 0.8, y - 2, x + w, y + h * 0.45);
  ctx.lineTo(x + w, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(x + w * 0.3, y + 5, w * 0.25, 3);
}

function drawStump(ctx: CanvasRenderingContext2D, x: number, w: number, h: number) {
  const y = GROUND_Y - h;
  ctx.fillStyle = '#7a4a22';
  ctx.beginPath();
  ctx.roundRect(x, y + 6, w, h - 6, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  for (let i = 1; i < 4; i++) ctx.fillRect(x + (w / 4) * i - 1, y + 12, 2, h - 16);
  ctx.fillStyle = '#e8c08a';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 7, w / 2, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b8864f';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 7, w / 4, 3.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#7da74a';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.2, y + 3, 6, 4, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawBee(ctx: CanvasRenderingContext2D, o: Obstacle, now: number) {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const flap = Math.sin(now / 30 + o.seed) * 0.5 + 0.5;
  // 날개
  ctx.fillStyle = 'rgba(220,240,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(cx - 4, cy - 12, 9, 6 + flap * 4, -0.5, 0, Math.PI * 2);
  ctx.ellipse(cx + 6, cy - 12, 9, 6 + flap * 4, 0.5, 0, Math.PI * 2);
  ctx.fill();
  // 몸통 (줄무늬)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, o.w / 2, o.h / 2.4, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(o.x, o.y, o.w, o.h);
  ctx.fillStyle = '#3b2a12';
  for (let i = 0; i < 3; i++) ctx.fillRect(o.x + 8 + i * 10, o.y, 5, o.h);
  ctx.restore();
  // 눈·침
  ctx.fillStyle = '#3b2a12';
  ctx.beginPath();
  ctx.arc(o.x + 6, cy - 2, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(o.x + o.w, cy);
  ctx.lineTo(o.x + o.w + 7, cy + 2);
  ctx.lineTo(o.x + o.w, cy + 4);
  ctx.fill();
}

function drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle, now: number) {
  if (o.kind === 'rock') drawRock(ctx, o.x, o.w, o.h);
  else if (o.kind === 'rocks') {
    drawRock(ctx, o.x, o.w * 0.48, o.h);
    drawRock(ctx, o.x + o.w * 0.45, o.w * 0.55, o.h * 0.9);
  } else if (o.kind === 'bee') drawBee(ctx, o, now);
  else drawStump(ctx, o.x, o.w, o.h);
}

export default function BamkongDashPage() {
  const { startScoreGame, finishScoreGame, dashPlays, isLoading, isEvolved, skinId, user, reload, level } = useBamkongGrowth();
  const MAX_PLAYS = scoreDailyLimit('dash', level);
  const aura = auraTierFor(level);
  const playsLeft = Math.max(0, MAX_PLAYS - dashPlays);

  const [phase, setPhase] = useState<ArcadePhase>('READY');
  const [countdown, setCountdown] = useState(COUNTDOWN_FROM);
  const [isStarting, setIsStarting] = useState(false);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [shake, setShake] = useState(false);
  const { best, submit: submitBest } = useBestRecord('dash');
  const { banner, show: showBanner, clear: clearBanner } = useArcadeBanner();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLSpanElement>(null);
  const levelRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef<ArcadePhase>('READY');
  const sim = useRef({
    frames: 0, ms: 0, scroll: 0, y: GROUND_Y - PLAYER_SIZE, vy: 0, grounded: true, squash: 0,
    jumpQueuedAt: -Infinity, nextSpawn: 100, lastSpawn: -999, obstacles: [] as Obstacle[], lastMeter: -1,
    level: 1, event: null as ActiveEvent | null, nextEventAt: 12000, lastEvent: null as EventType | null, rushLeft: 0,
  });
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
      clearBanner();
      const isNewBest = submitBest(meters);
      setResult({ label: '달린 거리', value: meters, unit: 'm', points: null, isNewBest });
      setPhase('GAMEOVER');

      const awarded = await finishScoreGame('dash', calculated);
      setResult((prev) => (prev ? { ...prev, points: awarded ?? 0 } : prev));
    };
  }, [finishScoreGame, submitBest, clearBanner]);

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
      const evActive = ev !== null && s.ms >= ev.startAt;
      const isBurst = evActive && ev.type === 'burst';
      const isLowGrav = evActive && ev.type === 'lowgrav';
      const speed = runSpeed(t) * (isBurst ? 1.35 : 1);

      if (playing) {
        s.frames += dt;
        s.ms += dt * FRAME_MS;
        s.scroll += speed * dt;

        // ── 단계 상승 ──
        const level = 1 + Math.floor(t / LEVEL_EVERY_SEC);
        if (level !== s.level) {
          s.level = level;
          if (levelRef.current) levelRef.current.textContent = `Lv.${level}`;
          if (!s.event) bannerRef.current(`Lv.${level} 속도 UP!`, 'level', '새로운 장애물이 나올 수 있어요', 1400);
        }

        // ── 이벤트 스케줄 ──
        if (!s.event && s.ms >= s.nextEventAt) {
          const type = pickEvent(t);
          if (type) {
            const cfg = EVENTS[type];
            const startAt = s.ms + EVENT_WARNING_MS;
            s.event = { type, startAt, endAt: startAt + cfg.durationMs, fired: false };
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
        if (evActive && !ev.fired) {
          ev.fired = true;
          if (ev.type === 'rush') {
            s.rushLeft = 4;
            s.nextSpawn = Math.min(s.nextSpawn, s.frames + 20);
          }
        }

        // ── 장애물 생성 ──
        if (s.frames >= s.nextSpawn) {
          let kind = pickObstacle(t);
          // 러시 중엔 바닥 장애물만 (연속 점프 리듬)
          if (s.rushLeft > 0 && kind === 'bee') kind = 'rock';
          // 벌은 1.15배 빨라서 앞 장애물과의 도착 간격이 (생성 간격 - 90/속도)로 줄어듦.
          // 앞 장애물을 넘는 점프(체공 약 44프레임)가 끝난 뒤 도착하도록 52프레임 이상일 때만
          if (kind === 'bee' && s.frames - s.lastSpawn < 52 + 90 / speed) kind = 'rock';
          s.lastSpawn = s.frames;
          const { w, h } = OBSTACLES[kind];
          s.obstacles.push({ x: W, y: kind === 'bee' ? BEE_TOP : GROUND_Y - h, w, h, kind, seed: Math.random() * 10 });
          // 벌 다음엔 착지할 여유를 조금 더
          const extra = kind === 'bee' || kind === 'rocks' ? 14 : 0;
          if (s.rushLeft > 0) {
            s.rushLeft--;
            s.nextSpawn = s.frames + 48 + Math.random() * 6 + extra;
          } else {
            s.nextSpawn = s.frames + spawnGap(t) + extra;
          }
        }

        // ── 점프 (버퍼 안에 누른 입력이면 착지하자마자 점프) ──
        if (s.grounded && now - s.jumpQueuedAt < JUMP_BUFFER_MS) {
          s.vy = isLowGrav ? LOW_GRAVITY_JUMP : JUMP_POWER;
          s.grounded = false;
          s.jumpQueuedAt = -Infinity;
        }
        s.vy += (isLowGrav ? LOW_GRAVITY : GRAVITY) * dt;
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

      // 질주 구간: 속도선
      if (playing && isBurst) {
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 9; i++) {
          const y = 40 + ((i * 53) % 260);
          const x = W - ((s.scroll * 2.2 + i * 137) % (W + 120));
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 70, y);
          ctx.stroke();
        }
      }

      // 그림자 (높이 뛸수록 작게)
      const air = Math.min(1, (GROUND_Y - PLAYER_SIZE - s.y) / 140);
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
      const auraX = PLAYER_X + PLAYER_SIZE / 2;
      const auraY = s.y + PLAYER_SIZE / 2 + runBob + idleBob;
      drawCharacterAura(ctx, auraX, auraY, PLAYER_SIZE, aura, now, 'back');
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
      drawCharacterAura(ctx, auraX, auraY, PLAYER_SIZE, aura, now, 'front');

      // 장애물 이동·충돌
      const px = PLAYER_X + HITBOX_SHRINK;
      const pw = PLAYER_SIZE - HITBOX_SHRINK * 2;
      const py = s.y + HITBOX_SHRINK;
      const ph = PLAYER_SIZE - HITBOX_SHRINK;
      for (let i = s.obstacles.length - 1; i >= 0; i--) {
        const o = s.obstacles[i];
        if (playing) {
          // 벌은 바닥 장애물보다 조금 빠르게 날아옴
          o.x -= speed * (o.kind === 'bee' ? 1.15 : 1) * dt;
          if (o.kind === 'bee') o.y = BEE_TOP + Math.sin(now / 180 + o.seed) * 6;
        }
        if (o.x + o.w < -10) {
          s.obstacles.splice(i, 1);
          continue;
        }
        drawObstacle(ctx, o, now);

        if (playing) {
          const shrink = 4;
          if (px < o.x + o.w - shrink && px + pw > o.x + shrink && py < o.y + o.h - shrink && py + ph > o.y + shrink) {
            phaseRef.current = 'GAMEOVER';
            onCrashRef.current();
            break;
          }
        }
      }

      // 안개: 화면 오른쪽(앞쪽)을 가림
      if (playing && evActive && ev.type === 'fog') {
        const fade = Math.min(1, (s.ms - ev.startAt) / 500, (ev.endAt - s.ms) / 500);
        const g = ctx.createLinearGradient(W * 0.5, 0, W * 0.72, 0);
        g.addColorStop(0, 'rgba(250,244,230,0)');
        g.addColorStop(1, `rgba(250,244,230,${0.97 * fade})`);
        ctx.fillStyle = g;
        ctx.fillRect(W * 0.5, 0, W * 0.5, H);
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
    const started = await startScoreGame('dash');
    setIsStarting(false);
    if (!started) return;

    const s = sim.current;
    s.frames = 0;
    s.ms = 0;
    s.obstacles = [];
    s.nextSpawn = 100;
    s.lastSpawn = -999;
    s.y = GROUND_Y - PLAYER_SIZE;
    s.vy = 0;
    s.grounded = true;
    s.squash = 0;
    s.jumpQueuedAt = -Infinity;
    s.lastMeter = -1;
    s.level = 1;
    s.event = null;
    s.lastEvent = null;
    s.nextEventAt = 12000;
    s.rushLeft = 0;
    if (hudRef.current) hudRef.current.textContent = '0m';
    if (levelRef.current) levelRef.current.textContent = 'Lv.1';
    setResult(null);
    clearBanner();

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
      howTo={<>바위와 그루터기를 뛰어넘으며 최대한 멀리 달리세요!<br />화면을 누르거나 Space · ↑ 키로 점프해요.<br />머리 위의 벌은 점프하면 부딪혀요. 멀리 갈수록 빨라져요!</>}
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
      banner={banner}
      adminTool={isAdmin ? { label: '관리자 · 도전 횟수 초기화', onClick: resetPlays, busy: isResetting } : null}
      frameProps={{
        onPointerDown: requestJump,
        className: 'cursor-pointer bg-[linear-gradient(180deg,#ffe9bf_0%,#fff4dc_55%,#f3e3c0_100%)]',
      }}
      hud={
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fffaf1]/90 border border-[#e8d5b5] font-black text-[#5c3a16] text-sm sm:text-base tabular-nums shadow">
          <Footprints className="w-4 h-4 text-amber-600" aria-hidden />
          <span ref={hudRef}>0m</span>
          <span className="text-[#d6c19c]" aria-hidden>·</span>
          <Gauge className="w-4 h-4 text-rose-500" aria-hidden />
          <span ref={levelRef}>Lv.1</span>
        </span>
      }
    >
      {/* 해 */}
      <div aria-hidden className="absolute top-[10%] right-[12%] w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[radial-gradient(circle,#fff6d5_0%,#ffd77a_55%,rgba(255,200,90,0)_72%)]" />
      <canvas ref={canvasRef} className="relative block w-full h-full" />
    </ArcadeFrame>
  );
}
