// app/admin/game/actions.ts
'use server';

import { getAdminDb } from '@/app/lib/firebaseAdmin';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import {
  assertDocId,
  runAdminAction,
  ValidationError,
  type ActionResult,
} from '@/app/lib/adminAction';
import {
  EVOLUTION_LEVEL,
  MAX_AP,
  MAX_LEVEL,
  MIN_LEVEL,
  maxApFor,
  type BamkongUser,
  type GameUserPatch,
} from './types';
import { MAX_SKIN_ID, SCORE_GAME_IDS, SCORE_HISTORY_FIELD } from '@/app/game/growthConfig';
import {
  sanitizeOwnedItems,
  sanitizePlacedItems,
  type RoomItemPosition,
} from '@/app/game/room/roomValidation';

const GROWTH = 'bamkong_growth';
const ROOMS = 'bamkong_rooms';
const LIST_FIELDS = ['name', 'guildNickname', 'globalName', 'level', 'exp', 'ap', 'masterAt'] as const;

function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  return runAdminAction(fn, 'admin/game');
}

/** 점수 게임 전체의 오늘 도전 기록을 비우는 필드 (게임이 늘어도 자동 포함) */
function emptyScoreHistories(): Record<string, Record<string, never>> {
  return Object.fromEntries(SCORE_GAME_IDS.map((id) => [SCORE_HISTORY_FIELD[id], {}]));
}

function refs(userId: string) {
  const id = assertDocId(userId, '유저 ID');
  const db = getAdminDb();
  return { db, growth: db.collection(GROWTH).doc(id), room: db.collection(ROOMS).doc(id) };
}

function toNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function toMillisOrNull(value: unknown): number | null {
  if (value instanceof Timestamp) return value.toMillis();
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/** update()는 문서가 없으면 NOT_FOUND(5)를 던짐. 없는 유저 문서가 새로 생기는 것을 막음 */
async function commitExisting(op: () => Promise<unknown>): Promise<void> {
  try {
    await op();
  } catch (error) {
    if ((error as { code?: unknown }).code === 5) {
      throw new ValidationError('해당 유저의 게임 데이터가 없습니다.');
    }
    throw error;
  }
}

// ───────────── 액션 ─────────────

export async function listGameUsers(): Promise<ActionResult<BamkongUser[]>> {
  return run(async () => {
    // select: 필요한 필드만 전송 (읽기 횟수는 문서 수 그대로, 전송량·직렬화 문제만 줄어듦)
    const snap = await getAdminDb().collection(GROWTH).select(...LIST_FIELDS).get();
    return snap.docs.map((d) => ({
      id: d.id,
      name: toOptionalString(d.get('name')),
      guildNickname: toOptionalString(d.get('guildNickname')),
      globalName: toOptionalString(d.get('globalName')) ?? '',
      level: toNumber(d.get('level'), MIN_LEVEL),
      exp: toNumber(d.get('exp'), 0),
      ap: toNumber(d.get('ap'), 0),
      masterAt: toMillisOrNull(d.get('masterAt')),
    }));
  });
}

export async function fillGameUserAp(userId: string): Promise<ActionResult<GameUserPatch>> {
  return run(async () => {
    const { growth } = refs(userId);
    // Lv.270부터 최대 행동력이 늘어나므로 레벨을 보고 채움
    const snap = await growth.get();
    if (!snap.exists) throw new ValidationError('해당 유저의 게임 데이터가 없습니다.');
    const ap = maxApFor(toNumber(snap.get('level'), MIN_LEVEL));
    await commitExisting(() => growth.update({ ap }));
    return { ap };
  });
}

export async function setGameUserLevel(
  userId: string,
  level: number,
): Promise<ActionResult<GameUserPatch>> {
  return run(async () => {
    if (!Number.isInteger(level) || level < MIN_LEVEL || level > MAX_LEVEL) {
      throw new ValidationError(`레벨은 ${MIN_LEVEL}~${MAX_LEVEL} 사이로 입력해 주세요.`);
    }

    const { growth } = refs(userId);
    // 진화 기준 레벨 미만이면 진화 상태도 함께 초기화
    const update: { level: number; isEvolved?: false; evolutionId?: null; equippedSkin?: FieldValue } =
      level < EVOLUTION_LEVEL
        ? { level, isEvolved: false, evolutionId: null, equippedSkin: FieldValue.delete() }
        : { level };

    await commitExisting(() => growth.update(update));
    return { level };
  });
}

export async function resetGameUserMinigames(userId: string): Promise<ActionResult<GameUserPatch>> {
  return run(async () => {
    const { growth } = refs(userId);
    await commitExisting(() => growth.update({ playedGamesTime: {} }));
    return {};
  });
}

/**
 * 오락실 점수 게임 전체 오늘 도전 횟수 초기화 (게임 테스트용)
 * 진행 중으로 남은 게임 기록(activeScoreGame)도 함께 지움
 */
export async function resetGameUserScorePlays(userId: string): Promise<ActionResult<GameUserPatch>> {
  return run(async () => {
    const { growth } = refs(userId);
    await commitExisting(() =>
      growth.update({ ...emptyScoreHistories(), activeScoreGame: FieldValue.delete() }),
    );
    return {};
  });
}

/** 성장 데이터 초기화 + 방 삭제를 batch로 묶음 (둘 다 성공하거나 둘 다 실패) */
export async function hardResetGameUser(userId: string): Promise<ActionResult<GameUserPatch>> {
  return run(async () => {
    const { db, growth, room } = refs(userId);
    const batch = db.batch();

    batch.update(growth, {
      level: MIN_LEVEL,
      exp: 0,
      ap: MAX_AP,
      gamePoints: 0,
      inventory: [],
      playedGamesTime: {},
      ...emptyScoreHistories(), // 점수 게임 전체 (예전엔 달려라 밤콩이 빠져 있었음)
      activeScoreGame: FieldValue.delete(),
      isEvolved: false,
      evolutionId: null,
      equippedSkin: FieldValue.delete(),
    });
    batch.delete(room); // 다음 입장 시 첫 방문 튜토리얼 발생

    await commitExisting(() => batch.commit());
    return { level: MIN_LEVEL, exp: 0, ap: MAX_AP };
  });
}

export async function deleteGameUser(userId: string): Promise<ActionResult<string>> {
  return run(async () => {
    const { db, growth, room } = refs(userId);
    const batch = db.batch();
    batch.delete(growth);
    batch.delete(room);
    await batch.commit();
    return userId;
  });
}

/** 관리자 포인트 지급 (미니게임 보상 함수를 빌려 쓰던 방식 대체) */
export async function giveGameUserPoints(userId: string, amount: number): Promise<ActionResult<number>> {
  return run(async () => {
    if (!Number.isInteger(amount) || amount < 1 || amount > 100_000) {
      throw new ValidationError('지급 포인트는 1~100,000 사이 정수로 입력해 주세요.');
    }
    const { growth } = refs(userId);
    await commitExisting(() => growth.update({ gamePoints: FieldValue.increment(amount) }));
    return amount;
  });
}

// ───────────── 방 관리 (관리자 패널) ─────────────

/** 보유 가구 + 배치 강제 설정 (보유하지 않은 가구의 배치는 자동 제외) */
export async function adminSetRoomItems(
  userId: string,
  ownedItems: string[],
  placedItems: RoomItemPosition[],
): Promise<ActionResult<null>> {
  return run(async () => {
    const owned = sanitizeOwnedItems(ownedItems);
    const ownedSet = new Set(owned);
    const placedInput = Array.isArray(placedItems)
      ? placedItems.filter((item) => ownedSet.has((item as { id?: string })?.id ?? ''))
      : [];
    const placed = sanitizePlacedItems(placedInput, owned);

    const { room } = refs(userId);
    await room.set({ ownedItems: owned, placedItems: placed }, { merge: true });
    return null;
  });
}

/** 외형 전체 해금 (1 ~ MAX_SKIN_ID) */
export async function adminUnlockAllSkins(userId: string): Promise<ActionResult<number[]>> {
  return run(async () => {
    const all = Array.from({ length: MAX_SKIN_ID }, (_, i) => i + 1);
    const { room } = refs(userId);
    await room.set({ unlockedSkins: all }, { merge: true });
    return all;
  });
}

/** 외형 초기화: 기본 진화형 1개만 남기고 장착 */
export async function adminResetSkins(userId: string): Promise<ActionResult<number>> {
  return run(async () => {
    const { growth, room } = refs(userId);
    const evolutionId = (await growth.get()).get('evolutionId');
    if (typeof evolutionId !== 'number') throw new ValidationError('진화 전 계정은 외형을 초기화할 수 없습니다.');

    const batch = getAdminDb().batch();
    batch.set(room, { unlockedSkins: [evolutionId], equippedSkin: evolutionId }, { merge: true });
    batch.update(growth, { equippedSkin: evolutionId });
    await batch.commit();
    return evolutionId;
  });
}