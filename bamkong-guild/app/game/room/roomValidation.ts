// app/game/room/roomValidation.ts
// 방 데이터 검증·변환 (서버 액션들이 함께 사용). ⚠️ 'use server' 아님
import { ValidationError } from '@/app/lib/adminAction';
import { INVENTORY_ITEMS, findInventoryItem } from './constants/inventory';
import { checkPlacement, findFreeSpot, fromLegacyPercent, type RoomItemPosition } from './roomGrid';

export type { RoomItemPosition } from './roomGrid';

export const ROOM_ITEM_IDS: ReadonlySet<string> = new Set(INVENTORY_ITEMS.map((item) => item.id));

export function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export function toNumberArray(value: unknown): number[] {
  return Array.isArray(value)
    ? value.filter((v): v is number => typeof v === 'number' && Number.isInteger(v))
    : [];
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** DB 값 하나 → 원하는 위치 (형식만 해석, 규칙 검사는 parsePlacedItems에서) */
function readRawPosition(raw: unknown): RoomItemPosition | null {
  // 아주 예전 형식: 가구 ID 문자열만 저장
  if (typeof raw === 'string') {
    const item = findInventoryItem(raw);
    return item ? { id: raw, gx: item.defaultCell[0], gy: item.defaultCell[1], flip: false } : null;
  }
  if (typeof raw !== 'object' || raw === null) return null;

  const { id, gx, gy, flip, xPos, yPos } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || !ROOM_ITEM_IDS.has(id)) return null;

  if (isFiniteNumber(gx) && isFiniteNumber(gy)) {
    return { id, gx: Math.round(gx), gy: Math.round(gy), flip: flip === true };
  }
  // 이전 형식: 화면 % 좌표 → 타일 좌표로 근사 변환
  if (isFiniteNumber(xPos) && isFiniteNumber(yPos)) {
    return { id, ...fromLegacyPercent(id, xPos, yPos), flip: false };
  }
  return null;
}

/**
 * DB → 화면: 예전 형식도 타일 좌표로 바꾸고, 겹치거나 벗어난 가구는 가까운 빈칸으로 옮김.
 * 빈칸이 없으면 배치에서 빼서 보관함으로 돌려보냄. (DB는 다음 저장 때 새 형식으로 바뀜)
 */
export function parsePlacedItems(value: unknown): RoomItemPosition[] {
  if (!Array.isArray(value)) return [];
  const out: RoomItemPosition[] = [];

  for (const raw of value) {
    const wanted = readRawPosition(raw);
    if (!wanted || out.some((p) => p.id === wanted.id)) continue;

    if (checkPlacement(wanted, out) === null) {
      out.push(wanted);
      continue;
    }
    const spot = findFreeSpot(wanted.id, wanted, out);
    if (spot) out.push(spot);
  }
  return out;
}

/** 보유 가구 목록 검증 (관리자용) */
export function sanitizeOwnedItems(input: unknown): string[] {
  if (!Array.isArray(input) || input.length > ROOM_ITEM_IDS.size) {
    throw new ValidationError('보유 가구 목록이 올바르지 않습니다.');
  }
  const out = new Set<string>();
  for (const id of input) {
    if (typeof id !== 'string' || !ROOM_ITEM_IDS.has(id)) throw new ValidationError('알 수 없는 가구가 있습니다.');
    out.add(id);
  }
  return [...out];
}

/** 배치 목록 검증 (저장용, 엄격): 존재하는 가구, 중복 없음, 보유한 가구만, 바닥 범위 안, 겹침 없음 */
export function sanitizePlacedItems(input: unknown, owned: readonly string[]): RoomItemPosition[] {
  if (!Array.isArray(input) || input.length > ROOM_ITEM_IDS.size) {
    throw new ValidationError('가구 배치 정보가 올바르지 않습니다.');
  }
  const ownedSet = new Set(owned);
  const out: RoomItemPosition[] = [];

  for (const raw of input) {
    if (typeof raw !== 'object' || raw === null) throw new ValidationError('가구 배치 정보가 올바르지 않습니다.');
    const { id, gx, gy, flip } = raw as Record<string, unknown>;

    if (typeof id !== 'string' || !ROOM_ITEM_IDS.has(id) || out.some((p) => p.id === id)) {
      throw new ValidationError('가구 배치 정보가 올바르지 않습니다.');
    }
    if (!ownedSet.has(id)) throw new ValidationError('보유하지 않은 가구가 포함되어 있습니다.');
    if (typeof gx !== 'number' || typeof gy !== 'number' || typeof flip !== 'boolean') {
      throw new ValidationError('가구 위치 값이 올바르지 않습니다.');
    }

    const pos: RoomItemPosition = { id, gx, gy, flip };
    const error = checkPlacement(pos, out);
    if (error === 'overlap') throw new ValidationError('겹쳐 있는 가구가 있습니다. 위치를 다시 확인해 주세요.');
    if (error !== null) throw new ValidationError('방 밖에 놓인 가구가 있습니다. 위치를 다시 확인해 주세요.');
    out.push(pos);
  }
  return out;
}
