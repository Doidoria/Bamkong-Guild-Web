// app/game/room/components/RoamingCharacter.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import { auraTierFor, formatLevel } from '../../growthConfig';
import { CharacterAura } from '../../components/PerkDecor';
import {
  GRID_SIZE,
  STAGE_W,
  depthAt,
  isWalkable,
  toPercent,
  toScreen,
  type Point,
  type RoomItemPosition,
} from '../roomGrid';

/** 초당 이동 칸 수 */
const SPEED = 3;
const START = { x: 7.5, y: 4.5 };
const CHARACTER_WIDTH = 128; // 1920px 기준
/** 발자국 (Lv.290 무지개 오라): 이 거리(칸)마다 하나, 최대 개수 */
const FOOTPRINT_STEP = 0.45;
const MAX_FOOTPRINTS = 14;

interface Footprint extends Point {
  id: number;
  flip: boolean;
}

export interface WalkTarget extends Point {
  /** 같은 곳을 다시 눌러도 이동하도록 바뀌는 값 */
  nonce: number;
}

interface RoamingCharacterProps {
  level: number;
  isEvolved: boolean;
  evolutionId: number | null;
  userName: string;
  placedItems: RoomItemPosition[];
  /** 바닥을 탭한 위치 (모바일 이동) */
  walkTarget: WalkTarget | null;
}

function findStart(placed: readonly RoomItemPosition[]): Point {
  if (isWalkable(START.x, START.y, placed)) return START;
  for (let gx = 0; gx < GRID_SIZE; gx++) {
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      if (isWalkable(gx + 0.5, gy + 0.5, placed)) return { x: gx + 0.5, y: gy + 0.5 };
    }
  }
  return START;
}

export default function RoamingCharacter({
  level, isEvolved, evolutionId, userName, placedItems, walkTarget,
}: RoamingCharacterProps) {
  const [position, setPosition] = useState<Point>(() => findStart(placedItems));
  const [isFlipped, setIsFlipped] = useState(false);
  const [isWalking, setIsWalking] = useState(false);
  const [speech, setSpeech] = useState<string | null>(null);
  const [footprints, setFootprints] = useState<Footprint[]>([]);
  const showFootprints = auraTierFor(level) >= 3;
  const showFootprintsRef = useRef(showFootprints);
  const lastFootRef = useRef<Point>(position);
  const footIdRef = useRef(0);

  const posRef = useRef(position);
  const placedRef = useRef(placedItems);
  const targetRef = useRef<Point | null>(null);
  const keys = useRef(new Set<string>());
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef(0);
  const speechTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startLoopRef = useRef<() => void>(() => {});

  useEffect(() => {
    placedRef.current = placedItems;
  }, [placedItems]);

  useEffect(() => {
    showFootprintsRef.current = showFootprints;
  }, [showFootprints]);

  // 이동 루프: 키를 누르고 있거나 목표 지점이 있을 때만 돈다 (가만히 있을 땐 리렌더 없음)
  useEffect(() => {
    const step = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000);
      lastTsRef.current = ts;

      const k = keys.current;
      let dx = 0;
      let dy = 0;
      // 화면 기준 방향 → 타일 방향 (w: 위, s: 아래, a: 왼쪽, d: 오른쪽)
      if (k.has('w')) { dx -= 1; dy -= 1; }
      if (k.has('s')) { dx += 1; dy += 1; }
      if (k.has('a')) { dx -= 1; dy += 1; }
      if (k.has('d')) { dx += 1; dy -= 1; }

      const prev = posRef.current;
      if (dx !== 0 || dy !== 0) {
        targetRef.current = null; // 키보드가 우선
      } else if (targetRef.current) {
        dx = targetRef.current.x - prev.x;
        dy = targetRef.current.y - prev.y;
        if (Math.hypot(dx, dy) < 0.05) {
          targetRef.current = null;
          dx = 0;
          dy = 0;
        }
      }

      if (dx === 0 && dy === 0) {
        rafRef.current = null;
        setIsWalking(false);
        return;
      }

      const len = Math.hypot(dx, dy);
      const dist = Math.min(SPEED * dt, targetRef.current ? len : Infinity);
      const mx = (dx / len) * dist;
      const my = (dy / len) * dist;

      // 가구 안에 갇힌 경우(가구를 캐릭터 위에 놓음)에는 자유롭게 빠져나올 수 있게
      const placed = placedRef.current;
      const free = !isWalkable(prev.x, prev.y, placed);
      const canGo = (x: number, y: number) => free || isWalkable(x, y, placed);

      // 막히면 벽을 따라 미끄러지듯 한 축으로만 이동
      let next: Point | null = null;
      if (canGo(prev.x + mx, prev.y + my)) next = { x: prev.x + mx, y: prev.y + my };
      else if (canGo(prev.x + mx, prev.y)) next = { x: prev.x + mx, y: prev.y };
      else if (canGo(prev.x, prev.y + my)) next = { x: prev.x, y: prev.y + my };

      if (next) {
        posRef.current = next;
        setPosition(next);
        setIsWalking(true);
        const screenDx = toScreen(next.x, next.y).x - toScreen(prev.x, prev.y).x;
        if (Math.abs(screenDx) > 0.01) setIsFlipped(screenDx < 0);

        // 발자국: 일정 거리마다 하나씩 (setState 횟수를 줄이려고 매 프레임이 아니라 거리 기준)
        const lastFoot = lastFootRef.current;
        if (showFootprintsRef.current && Math.hypot(next.x - lastFoot.x, next.y - lastFoot.y) >= FOOTPRINT_STEP) {
          lastFootRef.current = next;
          const id = ++footIdRef.current;
          setFootprints((list) => [...list.slice(-(MAX_FOOTPRINTS - 1)), { id, x: next.x, y: next.y, flip: id % 2 === 0 }]);
        }
      } else {
        targetRef.current = null; // 탭 이동 중 막히면 멈춤
      }
      rafRef.current = requestAnimationFrame(step);
    };

    startLoopRef.current = () => {
      if (rafRef.current !== null) return;
      lastTsRef.current = performance.now();
      rafRef.current = requestAnimationFrame(step);
    };

    const MOVE_KEYS = new Set(['w', 'a', 's', 'd']);
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (!MOVE_KEYS.has(key) || e.metaKey || e.ctrlKey || e.altKey) return;
      keys.current.add(key);
      startLoopRef.current();
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keys.current.delete(e.key.toLowerCase());
    };
    const handleBlur = () => keys.current.clear();

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, []);

  // 바닥 탭 → 그 지점으로 걸어감
  useEffect(() => {
    if (!walkTarget) return;
    targetRef.current = { x: walkTarget.x, y: walkTarget.y };
    startLoopRef.current();
  }, [walkTarget]);

  useEffect(() => () => {
    if (speechTimeoutRef.current) clearTimeout(speechTimeoutRef.current);
  }, []);

  const handleCharacterClick = () => {
    const dialogues = [
      `${userName}님, 방이 참 아늑하네요! 🌰`,
      `더 멋진 가구는 없나요, ${userName}님?`,
      `바닥이 너무 푹신해요! 최고야!`,
    ];
    setSpeech(dialogues[Math.floor(Math.random() * dialogues.length)]);
    if (speechTimeoutRef.current) clearTimeout(speechTimeoutRef.current);
    speechTimeoutRef.current = setTimeout(() => setSpeech(null), 3000);
  };

  const characterSrc = isEvolved && evolutionId
    ? `/images/evolutions/final-${evolutionId}.png`
    : `/images/characters/level-${Math.min(Math.floor(level / 10) + 1, 10)}.png`;

  const anchor = toPercent(toScreen(position.x, position.y));

  return (
    <>
    {showFootprints &&
      footprints.map((f) => {
        const p = toPercent(toScreen(f.x, f.y));
        return (
          <span
            key={f.id}
            aria-hidden
            className="absolute pointer-events-none animate-footprint text-[clamp(8px,1vw,16px)]"
            style={{ left: `${p.left}%`, top: `${p.top}%`, zIndex: 25, rotate: f.flip ? '12deg' : '-12deg', filter: `hue-rotate(${(f.id * 40) % 360}deg)` }}
          >
            🐾
          </span>
        );
      })}
    <div
      className="absolute"
      style={{
        left: `${anchor.left}%`,
        top: `${anchor.top}%`,
        width: `${(CHARACTER_WIDTH / STAGE_W) * 100}%`,
        zIndex: depthAt(position.x, position.y),
        transform: 'translate(-50%, -92%)',
      }}
    >
      <button
        type="button"
        aria-label={`${userName}의 밤콩이 (WASD로 이동, 바닥을 눌러도 이동)`}
        className="relative block w-full cursor-pointer"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={handleCharacterClick}
      >
        {speech && (
          <span className="absolute -top-16 left-1/2 -translate-x-1/2 bg-white text-stone-800 text-xs font-black px-3 py-1.5 rounded-2xl shadow-lg border-2 border-stone-100 whitespace-nowrap animate-[bounce_0.3s_ease-out] z-50 pointer-events-none">
            {speech}
            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-white border-b-2 border-r-2 border-stone-100 rotate-45" />
          </span>
        )}

        <span className="absolute -top-4 left-1/2 -translate-x-1/2 z-40 bg-gradient-to-r from-amber-400 to-orange-400 text-white text-[10px] font-black px-2.5 py-0.5 rounded-full shadow-md border-2 border-white pointer-events-none whitespace-nowrap">
          {formatLevel(level)}
        </span>

        <CharacterAura level={level}>
        <span className={`block ${isFlipped ? '-scale-x-100' : ''}`}>
          <img
            src={characterSrc}
            alt=""
            draggable={false}
            className={`w-full aspect-square object-contain drop-shadow-[0_10px_10px_rgba(0,0,0,0.3)] hover:brightness-110 transition-[filter] ${
              isWalking ? 'animate-[bounce_0.3s_infinite]' : ''
            }`}
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        </span>
        </CharacterAura>
      </button>
    </div>
    </>
  );
}
