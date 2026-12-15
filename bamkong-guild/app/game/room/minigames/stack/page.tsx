// app/game/room/minigames/stack/page.tsx
'use client';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Layers } from 'lucide-react';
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

const W = 600;
const H = 800;
const LAYER_H = 38;
const BASE_W = 300;
const BASE_Y = H - 90; // 받침대 윗면 (월드 좌표)
const CHAR_SIZE = 70;
/** 이 거리(px) 안으로 맞추면 PERFECT (잘리지 않음) */
const PERFECT_TOL = 6;
/** PERFECT 3연속부터 블록이 조금씩 다시 넓어짐 */
const GROW_COMBO = 3;
const GROW_PX = 12;
const POINTS_PER_FLOOR = 2;
const PERFECT_BONUS = 1;
const MAX_POINTS = SCORE_GAMES.stack.maxPoints;
/** 이 층마다 단계 상승 배너 */
const LEVEL_EVERY = 10;

/** n층 블록 속도(px/프레임): 4.2 → 최대 11 */
const blockSpeed = (n: number) => Math.min(11, 4.2 + n * 0.13);

interface Block {
  x: number;
  w: number;
}

interface Debris {
  x: number;
  y: number;
  w: number;
  vy: number;
  vx: number;
  rot: number;
  spin: number;
  floor: number;
}

interface FloatText {
  text: string;
  x: number;
  y: number;
  born: number;
  color: string;
}

/** 층마다 조금씩 다른 도토리·나무 색 */
const LAYER_COLORS: readonly [string, string][] = [
  ['#e7a95b', '#b8712c'],
  ['#d9934a', '#a35f22'],
  ['#f0bd72', '#c48038'],
  ['#c9853f', '#8f5320'],
  ['#e3a463', '#b26a2e'],
];

function drawLayer(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, floor: number, alpha = 1) {
  if (w <= 0) return;
  const [light, dark] = LAYER_COLORS[floor % LAYER_COLORS.length];
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(0, y, 0, y + LAYER_H);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(x, y, w, LAYER_H - 2, 9);
  ctx.fill();
  // 윗면 하이라이트 + 깍정이 무늬
  ctx.fillStyle = 'rgba(255,240,210,0.45)';
  ctx.fillRect(x + 6, y + 4, Math.max(0, w - 12), 4);
  ctx.fillStyle = 'rgba(92,58,22,0.18)';
  for (let px = x + 14; px < x + w - 10; px += 22) {
    ctx.beginPath();
    ctx.arc(px, y + LAYER_H / 2 + 3, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 높이 따라 낮 → 노을 → 밤 (층 수 기준 0~1) */
function drawSky(ctx: CanvasRenderingContext2D, height: number, now: number) {
  const k = Math.min(1, height / 45);
  const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const day = [[156, 214, 247], [214, 240, 255]];
  const dusk = [[244, 151, 120], [255, 216, 160]];
  const night = [[22, 27, 64], [70, 62, 120]];
  const [top, bottom] = k < 0.5
    ? [mix(day[0], dusk[0], k * 2), mix(day[1], dusk[1], k * 2)]
    : [mix(dusk[0], night[0], (k - 0.5) * 2), mix(dusk[1], night[1], (k - 0.5) * 2)];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgb(${top.join(',')})`);
  g.addColorStop(1, `rgb(${bottom.join(',')})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 별 (밤이 될수록)
  if (k > 0.55) {
    ctx.fillStyle = `rgba(255,255,255,${(k - 0.55) * 2})`;
    for (let i = 0; i < 40; i++) {
      const sx = (i * 137) % W;
      const sy = (i * 211) % (H - 200);
      const tw = 1 + ((Math.sin(now / 400 + i) + 1) / 2) * 1.5;
      ctx.fillRect(sx, sy, tw, tw);
    }
  }
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
  ctx.arc(x + 26 * s, y - 10 * s, 26 * s, 0, Math.PI * 2);
  ctx.arc(x + 54 * s, y, 20 * s, 0, Math.PI * 2);
  ctx.fill();
}

export default function AcornStackPage() {
  const { startScoreGame, finishScoreGame, scorePlays, isLoading, isEvolved, skinId, user, reload, level } = useBamkongGrowth();
  const MAX_PLAYS = scoreDailyLimit('stack', level);
  const aura = auraTierFor(level);
  const playsLeft = Math.max(0, MAX_PLAYS - scorePlays.stack);

  const [phase, setPhase] = useState<ArcadePhase>('READY');
  const [countdown, setCountdown] = useState(COUNTDOWN_FROM);
  const [isStarting, setIsStarting] = useState(false);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [shake, setShake] = useState(false);
  const { best, submit: submitBest } = useBestRecord('stack');
  const { banner, show: showBanner, clear: clearBanner } = useArcadeBanner();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const floorRef = useRef<HTMLSpanElement>(null);
  const comboRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef<ArcadePhase>('READY');
  const sim = useRef({
    stack: [{ x: (W - BASE_W) / 2, w: BASE_W }] as Block[],
    cur: { x: (W - BASE_W) / 2, w: BASE_W } as Block, // 대기 화면: 받침대 위에 올려 둠
    dir: 1,
    combo: 0,
    perfects: 0,
    camY: 0,
    debris: [] as Debris[],
    texts: [] as FloatText[],
    /** 캐릭터가 새 블록으로 옮겨 타는 연출 (ms) */
    hopFrom: null as { x: number; y: number; at: number } | null,
    falling: null as { x: number; y: number; vy: number; rot: number } | null,
    flashAt: -1e9,
  });
  const onCrashRef = useRef<() => void>(() => {});
  const dropRef = useRef<() => void>(() => {});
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

  // 게임 오버: 층수·PERFECT로 포인트 계산 (서버가 경과 시간 기준으로 다시 상한 적용)
  useEffect(() => {
    onCrashRef.current = async () => {
      const s = sim.current;
      const floors = s.stack.length - 1;
      const calculated = Math.min(MAX_POINTS, floors * POINTS_PER_FLOOR + s.perfects * PERFECT_BONUS);
      setShake(true);
      timersRef.current.push(setTimeout(() => setShake(false), 450));
      clearBanner();
      const isNewBest = submitBest(floors);
      setResult({ label: '쌓은 층', value: floors, unit: '층', points: calculated > 0 ? null : 0, isNewBest });
      // 떨어지는 연출을 잠깐 보여준 뒤 결과 카드
      timersRef.current.push(setTimeout(() => setPhase('GAMEOVER'), 700));

      if (calculated > 0) {
        const awarded = await finishScoreGame('stack', calculated);
        setResult((prev) => (prev ? { ...prev, points: awarded ?? 0 } : prev));
      }
    };
  }, [finishScoreGame, submitBest, clearBanner]);

  // 블록 내려놓기 (탭·클릭·스페이스)
  useEffect(() => {
    dropRef.current = () => {
      if (phaseRef.current !== 'PLAYING') return;
      const s = sim.current;
      const top = s.stack[s.stack.length - 1];
      const cur = s.cur;
      const floor = s.stack.length; // 지금 놓는 층 번호
      const y = BASE_Y - (floor + 1) * LAYER_H; // 월드 좌표
      const now = performance.now();

      const left = Math.max(cur.x, top.x);
      const right = Math.min(cur.x + cur.w, top.x + top.w);
      const overlap = right - left;

      if (overlap <= 0) {
        // 완전히 빗나감 → 블록과 함께 밤콩이 추락
        s.debris.push({ x: cur.x, y, w: cur.w, vy: 0, vx: s.dir * 2, rot: 0, spin: s.dir * 0.05, floor });
        s.falling = { x: cur.x + cur.w / 2, y: y - CHAR_SIZE + 6, vy: -4, rot: 0 };
        phaseRef.current = 'GAMEOVER';
        onCrashRef.current();
        return;
      }

      let placed: Block;
      if (Math.abs(cur.x - top.x) <= PERFECT_TOL) {
        s.combo += 1;
        s.perfects += 1;
        const grow = s.combo >= GROW_COMBO ? GROW_PX : 0;
        const w = Math.min(BASE_W, top.w + grow);
        placed = { x: top.x - (w - top.w) / 2, w };
        s.flashAt = now;
        s.texts.push({
          text: s.combo >= 2 ? `PERFECT ×${s.combo}` : 'PERFECT!',
          x: placed.x + placed.w / 2, y: y - 8, born: now, color: '#f59e0b',
        });
      } else {
        s.combo = 0;
        placed = { x: left, w: overlap };
        // 잘려 나간 조각
        const cutX = cur.x < top.x ? cur.x : right;
        s.debris.push({
          x: cutX, y, w: cur.w - overlap, vy: 0, vx: cur.x < top.x ? -1.5 : 1.5,
          rot: 0, spin: (cur.x < top.x ? -1 : 1) * 0.04, floor,
        });
      }
      s.stack.push(placed);

      const floors = s.stack.length - 1;
      if (floorRef.current) floorRef.current.textContent = `${floors}층`;
      if (comboRef.current) comboRef.current.textContent = s.combo >= 2 ? `✨ 콤보 ${s.combo}` : '';
      if (floors % LEVEL_EVERY === 0) {
        const msg = floors >= 40 ? '별이 보이기 시작해요' : floors >= 20 ? '노을이 져요' : '블록이 빨라져요';
        bannerRef.current(`${floors}층 돌파!`, 'level', msg, 1300);
      }

      // 다음 블록: 화면 밖 반대편에서 출발 (최소 이동 거리 확보)
      s.dir = Math.random() < 0.5 ? -1 : 1;
      s.cur = { x: s.dir > 0 ? -placed.w : W, w: placed.w };
      // 밤콩이는 방금 놓은 블록에서 새 블록으로 폴짝
      s.hopFrom = { x: placed.x + placed.w / 2, y: y - CHAR_SIZE + 6, at: now };
    };
  }, []);

  // 키보드 (스페이스 / 엔터 / ↓)
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || phaseRef.current !== 'PLAYING') return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowDown') {
        e.preventDefault();
        dropRef.current();
      }
    };
    window.addEventListener('keydown', onDown);
    return () => window.removeEventListener('keydown', onDown);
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
      const floor = s.stack.length;

      // ── 움직이는 블록 ──
      if (playing) {
        let speed = blockSpeed(floor - 1);
        // 25층부터 속도가 출렁임
        if (floor > 25) speed *= 1 + 0.35 * Math.sin(now / 260);
        s.cur.x += s.dir * speed * dt;
        // 화면 양 끝에서 반사 (블록 절반까지는 화면 밖으로 나갈 수 있음)
        if (s.dir > 0 && s.cur.x > W - s.cur.w / 2) s.dir = -1;
        if (s.dir < 0 && s.cur.x < -s.cur.w / 2) s.dir = 1;
      }

      // ── 카메라: 맨 위 블록이 화면 55% 높이에 오도록 부드럽게 ──
      const topWorldY = BASE_Y - floor * LAYER_H;
      const targetCam = Math.max(0, H * 0.55 - topWorldY);
      s.camY += (targetCam - s.camY) * Math.min(1, 0.12 * dt);
      const cy = (worldY: number) => worldY + s.camY;

      // ---- 그리기 ----
      drawSky(ctx, floor, now);
      // 구름 (아래쪽 하늘에만, 카메라를 따라 천천히)
      const cloudShift = s.camY * 0.4;
      if (floor < 30) {
        drawCloud(ctx, 60, 140 + cloudShift % 900, 1);
        drawCloud(ctx, 400, 300 + (cloudShift * 0.8) % 900, 0.8);
        drawCloud(ctx, 220, 520 + (cloudShift * 1.2) % 900, 0.6);
      }

      // 받침대 + 땅
      const groundY = cy(BASE_Y + LAYER_H);
      if (groundY < H + 10) {
        const g = ctx.createLinearGradient(0, groundY, 0, groundY + 80);
        g.addColorStop(0, '#8fbf5a');
        g.addColorStop(1, '#5b7d35');
        ctx.fillStyle = g;
        ctx.fillRect(0, groundY, W, H - groundY + 200);
      }

      // 쌓인 블록 (화면에 보이는 것만)
      s.stack.forEach((b, i) => {
        const y = cy(BASE_Y - i * LAYER_H);
        if (y > H || y < -LAYER_H) return;
        if (i === 0) {
          ctx.fillStyle = '#6b4a2b';
          ctx.beginPath();
          ctx.roundRect(b.x - 10, y, b.w + 20, LAYER_H, 10);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,240,210,0.25)';
          ctx.fillRect(b.x, y + 5, b.w, 4);
        } else {
          drawLayer(ctx, b.x, y, b.w, i);
        }
      });

      // PERFECT 반짝임 (맨 위 블록 테두리)
      const flash = 1 - (now - s.flashAt) / 350;
      if (flash > 0) {
        const t = s.stack[s.stack.length - 1];
        ctx.strokeStyle = `rgba(255,236,160,${flash})`;
        ctx.lineWidth = 4 + (1 - flash) * 6;
        ctx.beginPath();
        ctx.roundRect(t.x - 4 * (1 - flash), cy(BASE_Y - (s.stack.length - 1) * LAYER_H) - 2, t.w + 8 * (1 - flash), LAYER_H + 2, 12);
        ctx.stroke();
      }

      // 움직이는 블록 + 밤콩이
      const curY = cy(BASE_Y - floor * LAYER_H);
      if (phaseRef.current !== 'GAMEOVER') {
        // 놓일 자리 가이드 (아래 블록 위치)
        if (playing) {
          const top = s.stack[s.stack.length - 1];
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(top.x, curY, top.w, LAYER_H - 2);
        }
        drawLayer(ctx, s.cur.x, curY, s.cur.w, floor);
      }

      // 잘린 조각 (중력)
      for (let i = s.debris.length - 1; i >= 0; i--) {
        const d = s.debris[i];
        d.vy += 0.6 * dt;
        d.y += d.vy * dt;
        d.x += d.vx * dt;
        d.rot += d.spin * dt;
        const y = cy(d.y);
        if (y > H + 100) {
          s.debris.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(d.x + d.w / 2, y + LAYER_H / 2);
        ctx.rotate(d.rot);
        drawLayer(ctx, -d.w / 2, -LAYER_H / 2, d.w, d.floor, 0.95);
        ctx.restore();
      }

      // 밤콩이
      const img = sprite.current;
      const drawChar = (x: number, y: number, rot: number) => {
        drawCharacterAura(ctx, x, y + CHAR_SIZE / 2, CHAR_SIZE, aura, now, 'back');
        ctx.save();
        ctx.translate(x, y + CHAR_SIZE / 2);
        ctx.rotate(rot);
        if (img) ctx.drawImage(img, -CHAR_SIZE / 2, -CHAR_SIZE / 2, CHAR_SIZE, CHAR_SIZE);
        else {
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.roundRect(-CHAR_SIZE / 2, -CHAR_SIZE / 2, CHAR_SIZE, CHAR_SIZE, 14);
          ctx.fill();
        }
        ctx.restore();
        drawCharacterAura(ctx, x, y + CHAR_SIZE / 2, CHAR_SIZE, aura, now, 'front');
      };

      if (s.falling) {
        const f = s.falling;
        f.vy += 0.6 * dt;
        f.y += f.vy * dt;
        f.rot += 0.12 * dt;
        drawChar(f.x, cy(f.y), f.rot);
      } else {
        const rideX = s.cur.x + s.cur.w / 2;
        const rideY = BASE_Y - floor * LAYER_H - CHAR_SIZE + 6;
        const hop = s.hopFrom;
        const k = hop ? Math.min(1, (now - hop.at) / 220) : 1;
        if (hop && k >= 1) s.hopFrom = null;
        const x = hop ? hop.x + (rideX - hop.x) * k : rideX;
        const arc = hop ? Math.sin(k * Math.PI) * 28 : 0;
        const y = (hop ? hop.y + (rideY - hop.y) * k : rideY) - arc;
        const bob = playing ? 0 : Math.sin(now / 300) * 3;
        drawChar(x, cy(y) + bob, playing ? s.dir * 0.06 : 0);
      }

      // 떠오르는 글자 (PERFECT)
      for (let i = s.texts.length - 1; i >= 0; i--) {
        const t = s.texts[i];
        const age = (now - t.born) / 900;
        if (age >= 1) {
          s.texts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = 1 - age;
        ctx.font = '900 30px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#fff';
        const ty = cy(t.y) - age * 50;
        ctx.strokeText(t.text, t.x, ty);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, ty);
        ctx.restore();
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
    const started = await startScoreGame('stack'); // 서버에 시작 시각 기록
    setIsStarting(false);
    if (!started) return;

    const s = sim.current;
    s.stack = [{ x: (W - BASE_W) / 2, w: BASE_W }];
    s.dir = 1;
    s.cur = { x: -BASE_W, w: BASE_W };
    s.combo = 0;
    s.perfects = 0;
    s.camY = 0;
    s.debris = [];
    s.texts = [];
    s.hopFrom = null;
    s.falling = null;
    if (floorRef.current) floorRef.current.textContent = '0층';
    if (comboRef.current) comboRef.current.textContent = '';
    setResult(null);
    clearBanner();

    setCountdown(COUNTDOWN_FROM);
    setPhase('COUNTDOWN');
    for (let i = 1; i <= COUNTDOWN_FROM; i++) {
      timersRef.current.push(setTimeout(() => setCountdown(COUNTDOWN_FROM - i), i * 700));
    }
    timersRef.current.push(setTimeout(() => setPhase('PLAYING'), COUNTDOWN_FROM * 700 + 350));
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dropRef.current();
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
      title="도토리 쌓기"
      emoji="🧱"
      howTo={<>움직이는 블록을 타이밍 맞춰 내려놓아 높이 쌓으세요!<br />화면을 누르거나 스페이스 키로 내려놓아요.<br />삐져나온 부분은 잘려 나가고, 딱 맞추면 PERFECT!</>}
      pointRule={`1층마다 ${POINTS_PER_FLOOR}P · PERFECT +${PERFECT_BONUS}P · 최대 ${MAX_POINTS}P`}
      playsLeft={playsLeft}
      maxPlays={MAX_PLAYS}
      phase={phase}
      countdown={countdown}
      isStarting={isStarting}
      onStart={startGame}
      best={best}
      bestUnit="층"
      result={result}
      aspect="aspect-[3/4]"
      frameMaxWidth="max-w-[min(480px,calc((100dvh-9rem)*0.75))]"
      shake={shake}
      banner={banner}
      adminTool={isAdmin ? { label: '관리자 · 도전 횟수 초기화', onClick: resetPlays, busy: isResetting } : null}
      frameProps={{ onPointerDown: handlePointerDown, className: 'cursor-pointer' }}
      hud={
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fffaf1]/90 border border-[#e8d5b5] font-black text-[#5c3a16] text-sm sm:text-base tabular-nums shadow">
          <Layers className="w-4 h-4 text-amber-600" aria-hidden />
          <span ref={floorRef}>0층</span>
          <span ref={comboRef} className="text-amber-600 empty:hidden" />
        </span>
      }
    >
      <canvas ref={canvasRef} className="relative block w-full h-full" />
    </ArcadeFrame>
  );
}
