// app/admin/game/actions.ts
'use server';

import { getAdminDb } from '@/app/lib/firebaseAdmin';
import type { AdminSession } from '@/app/lib/auth';
import { addAdminLog } from '@/app/lib/adminLog';
import { FieldValue, Timestamp, type DocumentSnapshot, type UpdateData, type DocumentData } from 'firebase-admin/firestore';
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
  VOUCHER_LEVELS,
  displayName,
  maxApFor,
  type BamkongUser,
  type GameUserPatch,
  type VoucherLevel,
  type Vouchers,
} from './types';
import { MAX_SKIN_ID, SCORE_GAME_IDS, SCORE_HISTORY_FIELD } from '@/app/game/growthConfig';
import {
  sanitizeOwnedItems,
  sanitizePlacedItems,
  type RoomItemPosition,
} from '@/app/game/room/roomValidation';

const GROWTH = 'bamkong_growth';
const ROOMS = 'bamkong_rooms';
/** 상품권 지급 기록 (문서 ID = Discord ID). 게임 데이터를 초기화·삭제해도 남아야 중복 지급을 막을 수 있어 따로 저장 */
const PAYOUTS = 'reward_payouts';
/** 한 번에 지급할 수 있는 최대 포인트 */
const MAX_POINT_GRANT = 100_000;
const LIST_FIELDS = ['name', 'guildNickname', 'globalName', 'level', 'exp', 'ap', 'gamePoints', 'masterAt'] as const;

function run<T>(fn: (admin: AdminSession) => Promise<T>): Promise<ActionResult<T>> {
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

function nameOf(snap: DocumentSnapshot): string {
  return displayName({
    guildNickname: toOptionalString(snap.get('guildNickname')),
    name: toOptionalString(snap.get('name')),
    globalName: toOptionalString(snap.get('globalName')) ?? '',
  });
}

interface GrowthChange<T> {
  update: UpdateData<DocumentData>;
  action: string;
  detail?: string;
  result: T;
}

/** 성장 문서 읽기 → 변경 → 기록을 한 트랜잭션으로 처리. 없는 유저 문서가 새로 생기지 않음 */
async function changeGrowth<T>(
  admin: AdminSession,
  userId: string,
  build: (snap: DocumentSnapshot) => GrowthChange<T>,
  options: { deleteRoom?: boolean } = {},
): Promise<T> {
  const { db, growth, room } = refs(userId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(growth);
    if (!snap.exists) throw new ValidationError('해당 유저의 게임 데이터가 없습니다.');
    const { update, action, detail, result } = build(snap);
    tx.update(growth, update);
    if (options.deleteRoom) tx.delete(room);
    addAdminLog(tx, admin, { area: '게임', action, detail, targetId: userId, targetName: nameOf(snap) });
    return result;
  });
}

function parseVouchers(snap: DocumentSnapshot): Vouchers {
  const out: Vouchers = {};
  for (const level of VOUCHER_LEVELS) {
    const at = toMillisOrNull(snap.get(`levels.${level}.at`));
    if (at !== null) out[level] = { at, by: toOptionalString(snap.get(`levels.${level}.by`)) ?? '' };
  }
  return out;
}

// ───────────── 액션 ─────────────

export async function listGameUsers(): Promise<ActionResult<BamkongUser[]>> {
  return run(async () => {
    const db = getAdminDb();
    // select: 필요한 필드만 전송 (읽기 횟수는 문서 수 그대로, 전송량·직렬화 문제만 줄어듦)
    const [snap, payouts] = await Promise.all([
      db.collection(GROWTH).select(...LIST_FIELDS).get(),
      db.collection(PAYOUTS).get(), // 상품권을 받은 사람 수만큼만 읽음
    ]);
    const vouchers = new Map(payouts.docs.map((d) => [d.id, parseVouchers(d)]));
    return snap.docs.map((d) => ({
      id: d.id,
      name: toOptionalString(d.get('name')),
      guildNickname: toOptionalString(d.get('guildNickname')),
      globalName: toOptionalString(d.get('globalName')) ?? '',
      level: toNumber(d.get('level'), MIN_LEVEL),
      exp: toNumber(d.get('exp'), 0),
      ap: toNumber(d.get('ap'), 0),
      gamePoints: toNumber(d.get('gamePoints'), 0),
      masterAt: toMillisOrNull(d.get('masterAt')),
      vouchers: vouchers.get(d.id) ?? {},
    }));
  });
}

export async function fillGameUserAp(userId: string): Promise<ActionResult<GameUserPatch>> {
  return run((admin) =>
    changeGrowth(admin, userId, (snap) => {
      // Lv.270부터 최대 행동력이 늘어나므로 레벨을 보고 채움
      const ap = maxApFor(toNumber(snap.get('level'), MIN_LEVEL));
      return { update: { ap }, action: '행동력 충전', detail: `${toNumber(snap.get('ap'), 0)} → ${ap}`, result: { ap } };
    }),
  );
}

export async function setGameUserLevel(userId: string, level: number): Promise<ActionResult<GameUserPatch>> {
  return run(async (admin) => {
    if (!Number.isInteger(level) || level < MIN_LEVEL || level > MAX_LEVEL) {
      throw new ValidationError(`레벨은 ${MIN_LEVEL}~${MAX_LEVEL} 사이로 입력해 주세요.`);
    }
    return changeGrowth(admin, userId, (snap) => ({
      // 진화 기준 레벨 미만이면 진화 상태도 함께 초기화
      update:
        level < EVOLUTION_LEVEL
          ? { level, isEvolved: false, evolutionId: null, equippedSkin: FieldValue.delete() }
          : { level },
      action: '레벨 변경',
      detail: `Lv.${toNumber(snap.get('level'), MIN_LEVEL)} → Lv.${level}`,
      result: { level },
    }));
  });
}

export async function resetGameUserMinigames(userId: string): Promise<ActionResult<GameUserPatch>> {
  return run((admin) => changeGrowth(admin, userId, () => ({ update: { playedGamesTime: {} }, action: '충전소 기록 초기화', result: {} })));
}

/**
 * 오락실 점수 게임 전체 오늘 도전 횟수 초기화 (게임 테스트용)
 * 진행 중으로 남은 게임 기록(activeScoreGame)도 함께 지움
 */
export async function resetGameUserScorePlays(userId: string): Promise<ActionResult<GameUserPatch>> {
  return run((admin) =>
    changeGrowth(admin, userId, () => ({
      update: { ...emptyScoreHistories(), activeScoreGame: FieldValue.delete() },
      action: '오락실 횟수 초기화',
      result: {},
    })),
  );
}

/** 성장 데이터를 첫 접속 상태로 되돌리고 방 삭제. 상품권 지급 기록(PAYOUTS)은 중복 지급을 막으려고 남김 */
export async function hardResetGameUser(userId: string): Promise<ActionResult<GameUserPatch>> {
  return run((admin) =>
    changeGrowth(
      admin,
      userId,
      (snap) => ({
        update: {
          level: MIN_LEVEL,
          exp: 0,
          ap: MAX_AP,
          gamePoints: 0,
          inventory: [],
          playedGamesTime: {},
          ...emptyScoreHistories(), // 점수 게임 전체
          activeScoreGame: FieldValue.delete(),
          isEvolved: false,
          evolutionId: null,
          equippedSkin: FieldValue.delete(),
          // 초월 보상(포인트·한정판 가구)을 다시 받을 수 있게 수령 기록과 Lv.300 달성일도 삭제
          perkClaims: FieldValue.delete(),
          masterAt: FieldValue.delete(),
        },
        action: '게임 전체 초기화',
        detail: `초기화 전 Lv.${toNumber(snap.get('level'), MIN_LEVEL)} · ${toNumber(snap.get('gamePoints'), 0).toLocaleString('ko-KR')}P`,
        result: { level: MIN_LEVEL, exp: 0, ap: MAX_AP, gamePoints: 0, masterAt: null },
      }),
      { deleteRoom: true }, // 다음 입장 시 첫 방문 튜토리얼 발생
    ),
  );
}

export async function deleteGameUser(userId: string): Promise<ActionResult<string>> {
  return run(async (admin) => {
    const { db, growth, room } = refs(userId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(growth);
      tx.delete(growth);
      tx.delete(room);
      if (!snap.exists) return;
      addAdminLog(tx, admin, {
        area: '게임', action: '게임 데이터 삭제', targetId: userId, targetName: nameOf(snap),
        detail: `삭제 전 Lv.${toNumber(snap.get('level'), MIN_LEVEL)} · ${toNumber(snap.get('gamePoints'), 0).toLocaleString('ko-KR')}P`,
      });
    });
    return userId;
  });
}

/** 관리자 포인트 지급. 지급한 뒤의 보유 포인트를 돌려줌 */
export async function giveGameUserPoints(userId: string, amount: number): Promise<ActionResult<number>> {
  return run(async (admin) => {
    if (!Number.isInteger(amount) || amount < 1 || amount > MAX_POINT_GRANT) {
      throw new ValidationError(`지급 포인트는 1~${MAX_POINT_GRANT.toLocaleString('ko-KR')} 사이 정수로 입력해 주세요.`);
    }
    return changeGrowth(admin, userId, (snap) => {
      const next = Math.max(0, toNumber(snap.get('gamePoints'), 0)) + amount;
      return {
        update: { gamePoints: next },
        action: '포인트 지급',
        detail: `+${amount.toLocaleString('ko-KR')}P (보유 ${next.toLocaleString('ko-KR')}P)`,
        result: next,
      };
    });
  });
}

/**
 * 상품권 지급 여부 표시. 트랜잭션으로 읽고 써서 두 관리자가 동시에 눌러도 한 번만 기록됨
 * (실제 상품권 전송은 하지 않음)
 */
export async function setVoucherPaid(userId: string, level: VoucherLevel, paid: boolean): Promise<ActionResult<Vouchers>> {
  return run(async (admin) => {
    if (!VOUCHER_LEVELS.includes(level) || typeof paid !== 'boolean') throw new ValidationError('잘못된 요청입니다.');
    const { db, growth } = refs(userId);
    const payout = db.collection(PAYOUTS).doc(growth.id);

    return db.runTransaction(async (tx) => {
      const [user, record] = await Promise.all([tx.get(growth), tx.get(payout)]);
      if (!user.exists) throw new ValidationError('해당 유저의 게임 데이터가 없습니다.');
      const current = parseVouchers(record);
      const existing = current[level];

      if (paid && existing) throw new ValidationError(`이미 ${existing.by || '다른 관리자'}님이 지급으로 표시했습니다. 새로고침해 주세요.`);
      if (paid && toNumber(user.get('level'), MIN_LEVEL) < level) throw new ValidationError(`아직 Lv.${level}에 도달하지 않은 유저입니다.`);

      const next: Vouchers = { ...current };
      if (paid) {
        const now = Timestamp.now();
        const by = admin.name ?? admin.discordId;
        next[level] = { at: now.toMillis(), by };
        tx.set(payout, { levels: { [level]: { at: now, by } } }, { merge: true });
      } else {
        if (!existing) return current;
        delete next[level];
        tx.update(payout, { [`levels.${level}`]: FieldValue.delete() });
      }
      addAdminLog(tx, admin, {
        area: '게임', action: paid ? '상품권 지급 표시' : '상품권 지급 취소', targetId: growth.id, targetName: nameOf(user), detail: `Lv.${level} 상품권`,
      });
      return next;
    });
  });
}

// ───────────── 방 관리 (관리자 패널) ─────────────

/** 방 문서 변경 + 기록 */
async function changeRoom(admin: AdminSession, userId: string, data: DocumentData, action: string, detail = ''): Promise<void> {
  const { db, growth, room } = refs(userId);
  const user = await growth.get();
  const batch = db.batch();
  batch.set(room, data, { merge: true });
  addAdminLog(batch, admin, { area: '게임', action, detail, targetId: userId, targetName: nameOf(user) });
  await batch.commit();
}

/** 보유 가구 + 배치 강제 설정 (보유하지 않은 가구의 배치는 자동 제외) */
export async function adminSetRoomItems(
  userId: string,
  ownedItems: string[],
  placedItems: RoomItemPosition[],
): Promise<ActionResult<null>> {
  return run(async (admin) => {
    const owned = sanitizeOwnedItems(ownedItems);
    const ownedSet = new Set(owned);
    const placedInput = Array.isArray(placedItems)
      ? placedItems.filter((item) => ownedSet.has((item as { id?: string })?.id ?? ''))
      : [];
    const placed = sanitizePlacedItems(placedInput, owned);
    await changeRoom(admin, userId, { ownedItems: owned, placedItems: placed }, '방 가구 변경', `보유 ${owned.length}개 · 배치 ${placed.length}개`);
    return null;
  });
}

/** 외형 전체 해금 (1 ~ MAX_SKIN_ID) */
export async function adminUnlockAllSkins(userId: string): Promise<ActionResult<number[]>> {
  return run(async (admin) => {
    const all = Array.from({ length: MAX_SKIN_ID }, (_, i) => i + 1);
    await changeRoom(admin, userId, { unlockedSkins: all }, '외형 전체 해금');
    return all;
  });
}

/** 외형 초기화: 기본 진화형 1개만 남기고 장착 */
export async function adminResetSkins(userId: string): Promise<ActionResult<number>> {
  return run(async (admin) => {
    const { db, growth, room } = refs(userId);
    const user = await growth.get();
    const evolutionId: unknown = user.get('evolutionId');
    if (typeof evolutionId !== 'number') throw new ValidationError('진화 전 계정은 외형을 초기화할 수 없습니다.');

    const batch = db.batch();
    batch.set(room, { unlockedSkins: [evolutionId], equippedSkin: evolutionId }, { merge: true });
    batch.update(growth, { equippedSkin: evolutionId });
    addAdminLog(batch, admin, { area: '게임', action: '외형 초기화', targetId: userId, targetName: nameOf(user) });
    await batch.commit();
    return evolutionId;
  });
}
