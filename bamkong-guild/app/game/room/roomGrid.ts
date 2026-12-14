// app/game/room/roomGrid.ts
// 아이소메트릭 방 그리드: 좌표 변환 + 배치 규칙 (클라이언트·서버 공용, ⚠️ 'use server' 아님)
//
// - 데이터는 화면 좌표(%)가 아니라 타일 좌표 (gx, gy)로 저장한다.
// - 화면 위치는 배경 이미지(1920x1080)의 바닥 꼭짓점 3개로 만든 변환식으로 계산한다.
//   gx +1 = 오른쪽 아래로 한 칸, gy +1 = 왼쪽 아래로 한 칸
import { findInventoryItem, type InventoryItem } from './constants/inventory';

export const GRID_SIZE = 10;
export const STAGE_W = 1920;
export const STAGE_H = 1080;

/** 배경 이미지(isometric-room-bg.jpg) 위 바닥 꼭짓점 (px) */
const FLOOR_BACK = { x: 940, y: 505 }; // 두 벽이 만나는 안쪽 모서리 = (0, 0)
const FLOOR_RIGHT = { x: 1525, y: 762 }; // (GRID_SIZE, 0)
const FLOOR_LEFT = { x: 330, y: 752 }; // (0, GRID_SIZE)

const AXIS_GX = { x: (FLOOR_RIGHT.x - FLOOR_BACK.x) / GRID_SIZE, y: (FLOOR_RIGHT.y - FLOOR_BACK.y) / GRID_SIZE };
const AXIS_GY = { x: (FLOOR_LEFT.x - FLOOR_BACK.x) / GRID_SIZE, y: (FLOOR_LEFT.y - FLOOR_BACK.y) / GRID_SIZE };
const DET = AXIS_GX.x * AXIS_GY.y - AXIS_GX.y * AXIS_GY.x;

/** 벽 장식이 바닥에서 떠 있는 높이 (px) */
export const WALL_ELEVATION = 150;

/** 벽난로 앞 바닥 (가구 배치 불가) */
const BLOCKED_FLOOR_CELLS: ReadonlySet<string> = new Set(['0,3', '0,4', '0,5', '0,6']);
/** 왼쪽 벽에서 장식을 걸 수 있는 구간 [시작, 끝) — 벽난로 구간 제외 */
const WALL_SPANS: readonly (readonly [number, number])[] = [
  [0, 3],
  [7, GRID_SIZE],
];

export interface Point {
  x: number;
  y: number;
}

/** DB에 저장되는 배치 정보 */
export interface RoomItemPosition {
  id: string;
  gx: number;
  gy: number;
  /** 좌우 반전(회전). 바닥 가구는 차지하는 칸의 가로·세로도 바뀜 */
  flip: boolean;
}

export interface Rect {
  gx: number;
  gy: number;
  w: number;
  d: number;
}

// ───────────── 좌표 변환 ─────────────

/** 타일 좌표 → 화면 좌표 (1920x1080 기준 px). 소수 좌표도 가능 */
export function toScreen(gx: number, gy: number): Point {
  return {
    x: FLOOR_BACK.x + gx * AXIS_GX.x + gy * AXIS_GY.x,
    y: FLOOR_BACK.y + gx * AXIS_GX.y + gy * AXIS_GY.y,
  };
}

/** 화면 좌표 (1920x1080 기준 px) → 타일 좌표 (소수) */
export function toGrid(x: number, y: number): Point {
  const dx = x - FLOOR_BACK.x;
  const dy = y - FLOOR_BACK.y;
  return {
    x: (dx * AXIS_GY.y - dy * AXIS_GY.x) / DET,
    y: (AXIS_GX.x * dy - AXIS_GX.y * dx) / DET,
  };
}

/** px → 스테이지 기준 % (CSS left/top 용) */
export function toPercent(p: Point): { left: number; top: number } {
  return { left: (p.x / STAGE_W) * 100, top: (p.y / STAGE_H) * 100 };
}

export function polygonOf(rect: Rect): Point[] {
  return [
    toScreen(rect.gx, rect.gy),
    toScreen(rect.gx + rect.w, rect.gy),
    toScreen(rect.gx + rect.w, rect.gy + rect.d),
    toScreen(rect.gx, rect.gy + rect.d),
  ];
}

// ───────────── 가구 영역 ─────────────

export function rectOf(item: InventoryItem, pos: Pick<RoomItemPosition, 'gx' | 'gy' | 'flip'>): Rect {
  const [a, b] = item.size;
  // 벽 장식: 왼쪽 벽(gx = 0)을 따라 gy 방향으로 a칸. 겹침 검사를 위해 두께 1칸으로 취급
  if (item.layer === 'wall') return { gx: 0, gy: pos.gy, w: 1, d: a };
  return pos.flip ? { gx: pos.gx, gy: pos.gy, w: b, d: a } : { gx: pos.gx, gy: pos.gy, w: a, d: b };
}

/** 이미지 기준점(가운데 아래) — 바닥 가구는 차지한 칸의 앞쪽, 벽 장식은 벽 위 */
export function anchorOf(item: InventoryItem, pos: RoomItemPosition): Point {
  const r = rectOf(item, pos);
  if (item.layer === 'wall') {
    const base = toScreen(0, r.gy + r.d / 2);
    return { x: base.x, y: base.y - WALL_ELEVATION };
  }
  const center = toScreen(r.gx + r.w / 2, r.gy + r.d / 2);
  if (item.layer === 'rug') return center; // 깔개는 이미지 가운데를 칸 가운데에
  const front = toScreen(r.gx + r.w, r.gy + r.d);
  return { x: center.x, y: center.y + (front.y - center.y) * 0.7 };
}

/** 그리는 순서(z-index) — 배경 < 밤 효과 < 깔개 < 벽 장식 < 배치 가이드 < 바닥 가구·캐릭터(앞쪽일수록 위) */
export const Z = { night: 1, rug: 10, wall: 20, guide: 30, portal: 400, toolbar: 500 } as const;

/** 앞뒤 순서: 앞쪽(gx+gy가 클수록)이 위에 그려짐. 깔개·벽은 항상 뒤 */
export function depthOf(item: InventoryItem, pos: RoomItemPosition): number {
  if (item.layer === 'rug') return Z.rug;
  if (item.layer === 'wall') return Z.wall;
  const r = rectOf(item, pos);
  return depthAt(r.gx + r.w / 2, r.gy + r.d / 2);
}

export function depthAt(gx: number, gy: number): number {
  return 100 + Math.round((gx + gy) * 10);
}

// ───────────── 배치 규칙 ─────────────

function overlaps(a: Rect, b: Rect): boolean {
  return a.gx < b.gx + b.w && b.gx < a.gx + a.w && a.gy < b.gy + b.d && b.gy < a.gy + a.d;
}

function isInBounds(item: InventoryItem, r: Rect): boolean {
  if (item.layer === 'wall') {
    return WALL_SPANS.some(([start, end]) => r.gy >= start && r.gy + r.d <= end);
  }
  if (r.gx < 0 || r.gy < 0 || r.gx + r.w > GRID_SIZE || r.gy + r.d > GRID_SIZE) return false;
  if (item.layer === 'rug') return true;
  for (let x = r.gx; x < r.gx + r.w; x++) {
    for (let y = r.gy; y < r.gy + r.d; y++) {
      if (BLOCKED_FLOOR_CELLS.has(`${x},${y}`)) return false;
    }
  }
  return true;
}

export type PlacementError = 'unknown' | 'invalid' | 'out-of-bounds' | 'overlap';

/** 한 가구를 이 위치에 둘 수 있는지 (others = 이미 놓인 다른 가구들) */
export function checkPlacement(pos: RoomItemPosition, others: readonly RoomItemPosition[]): PlacementError | null {
  const item = findInventoryItem(pos.id);
  if (!item) return 'unknown';
  if (!Number.isInteger(pos.gx) || !Number.isInteger(pos.gy) || typeof pos.flip !== 'boolean') return 'invalid';
  if (item.layer === 'wall' && (pos.gx !== 0 || pos.flip)) return 'invalid';

  const rect = rectOf(item, pos);
  if (!isInBounds(item, rect)) return 'out-of-bounds';

  for (const other of others) {
    if (other.id === pos.id) continue;
    const otherItem = findInventoryItem(other.id);
    if (!otherItem || otherItem.layer !== item.layer) continue; // 같은 층끼리만 겹침 검사
    if (overlaps(rect, rectOf(otherItem, other))) return 'overlap';
  }
  return null;
}

/** 캐릭터가 서 있을 수 없는 곳 (바닥 가구·벽난로) */
export function isWalkable(gx: number, gy: number, placed: readonly RoomItemPosition[]): boolean {
  const margin = 0.2;
  if (gx < margin || gy < margin || gx > GRID_SIZE - margin || gy > GRID_SIZE - margin) return false;
  if (BLOCKED_FLOOR_CELLS.has(`${Math.floor(gx)},${Math.floor(gy)}`)) return false;
  for (const pos of placed) {
    const item = findInventoryItem(pos.id);
    if (!item || item.layer !== 'floor') continue;
    const r = rectOf(item, pos);
    if (gx > r.gx && gx < r.gx + r.w && gy > r.gy && gy < r.gy + r.d) return false;
  }
  return true;
}

/** preferred 근처에서 둘 수 있는 가장 가까운 칸 (없으면 null) */
export function findFreeSpot(
  id: string,
  preferred: { gx: number; gy: number; flip?: boolean },
  others: readonly RoomItemPosition[],
): RoomItemPosition | null {
  const item = findInventoryItem(id);
  if (!item) return null;

  const flips = item.layer === 'wall' ? [false] : [preferred.flip ?? false, !(preferred.flip ?? false)];
  const candidates: { pos: RoomItemPosition; dist: number }[] = [];

  for (const flip of flips) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      if (item.layer === 'wall' && gx > 0) break;
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        const pos: RoomItemPosition = { id, gx, gy, flip };
        if (checkPlacement(pos, others) !== null) continue;
        // 방향을 바꾼 자리는 같은 거리라도 뒤로 미룸
        const dist = (gx - preferred.gx) ** 2 + (gy - preferred.gy) ** 2 + (flip === (preferred.flip ?? false) ? 0 : 0.5);
        candidates.push({ pos, dist });
      }
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);
  return candidates[0]?.pos ?? null;
}

/** 예전 형식(화면 % 좌표)을 타일 좌표로 근사 변환 */
export function fromLegacyPercent(id: string, xPos: number, yPos: number): { gx: number; gy: number } {
  const item = findInventoryItem(id);
  const screen = { x: (xPos / 100) * STAGE_W, y: (yPos / 100) * STAGE_H };
  if (!item) return { gx: 0, gy: 0 };

  if (item.layer === 'wall') {
    // 벽을 따라 x 위치만 사용
    const t = (screen.x - FLOOR_BACK.x) / AXIS_GY.x;
    return { gx: 0, gy: Math.round(t - item.size[0] / 2) };
  }
  // 예전 좌표는 이미지 아래쪽 = 가구 앞쪽 끝이므로 크기만큼 뒤로 당김
  const g = toGrid(screen.x, screen.y);
  return {
    gx: Math.round(g.x - item.size[0] * 0.85),
    gy: Math.round(g.y - item.size[1] * 0.85),
  };
}
