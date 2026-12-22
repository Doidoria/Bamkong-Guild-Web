// app/admin/actions.ts
'use server';

import type { DocumentSnapshot } from 'firebase-admin/firestore';
import { getAdminDb } from '@/app/lib/firebaseAdmin';
import type { AdminSession } from '@/app/lib/auth';
import { addAdminLog } from '@/app/lib/adminLog';
import { runAdminAction, ValidationError, type ActionResult } from '@/app/lib/adminAction';
import { getDaysSinceJoined, getPromotionInfo, todayKST } from './utils';
import type { GuildMember, MemberPatch, NewMemberInput } from './types';

export type { ActionResult };

const COLLECTION = 'members';
const RANKS: readonly GuildMember['rank'][] = ['새싹', '밤콩', '알밤콩', '명예 밤콩', '부대장'];
const PROMOTION_STATUSES: readonly GuildMember['promotion_status'][] = ['등업 대기', '조건 충족', '등업 완료'];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DISCORD_ID_PATTERN = /^\d{17,20}$/;
const MAX_NICKNAME = 30;
const MAX_TEXT = 500;

/** 모든 액션 공통: 관리자 검증 + 에러 처리 (app/lib/adminAction.ts) */
function run<T>(fn: (admin: AdminSession) => Promise<T>): Promise<ActionResult<T>> {
  return runAdminAction(fn, 'admin action');
}

function memberRef(id: string) {
  if (typeof id !== 'string' || !id || id.includes('/') || id.length > 128) {
    throw new ValidationError('잘못된 길드원 ID입니다.');
  }
  return getAdminDb().collection(COLLECTION).doc(id);
}

function toMember(snap: DocumentSnapshot): GuildMember {
  return { id: snap.id, ...snap.data() } as GuildMember;
}

function validNickname(value: unknown): string {
  if (typeof value !== 'string') throw new ValidationError('닉네임이 올바르지 않습니다.');
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_NICKNAME) {
    throw new ValidationError(`닉네임은 1~${MAX_NICKNAME}자로 입력해 주세요.`);
  }
  return trimmed;
}

function validText(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length > MAX_TEXT) {
    throw new ValidationError(`${label}은(는) ${MAX_TEXT}자 이하로 입력해 주세요.`);
  }
  return value;
}

function validDate(value: unknown, label: string, allowEmpty: boolean): string {
  if (typeof value === 'string' && (DATE_PATTERN.test(value) || (allowEmpty && value === ''))) return value;
  throw new ValidationError(`${label} 날짜 형식이 올바르지 않습니다.`);
}

function validBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new ValidationError(`${label} 값이 올바르지 않습니다.`);
  return value;
}

/** 허용된 필드만 검증해서 통과 (그 외 필드는 무시) */
function sanitizePatch(input: MemberPatch): MemberPatch {
  const out: MemberPatch = {};

  for (const [key, value] of Object.entries(input ?? {})) {
    if (value === undefined) continue;

    switch (key) {
      case 'nickname':
        out.nickname = validNickname(value);
        break;
      case 'rank':
        if (!RANKS.includes(value as GuildMember['rank'])) throw new ValidationError('알 수 없는 등급입니다.');
        out.rank = value as GuildMember['rank'];
        break;
      case 'promotion_status':
        if (!PROMOTION_STATUSES.includes(value as GuildMember['promotion_status'])) {
          throw new ValidationError('알 수 없는 등업 상태입니다.');
        }
        out.promotion_status = value as GuildMember['promotion_status'];
        break;
      case 'joined_at':
        out.joined_at = validDate(value, '가입일', false);
        break;
      case 'last_promoted_at':
        out.last_promoted_at = validDate(value, '최근 등업일', true);
        break;
      case 'break_start_date':
        out.break_start_date = validDate(value, '휴식 시작일', true);
        break;
      case 'break_end_date':
        out.break_end_date = validDate(value, '복귀 예정일', true);
        break;
      case 'warning_count':
        if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 10) {
          throw new ValidationError('경고 횟수가 올바르지 않습니다.');
        }
        out.warning_count = value as number;
        break;
      case 'custom_req_days':
        if (value !== null && (!Number.isInteger(value) || (value as number) < 1 || (value as number) > 3650)) {
          throw new ValidationError('등업 필요 일수가 올바르지 않습니다.');
        }
        out.custom_req_days = value as number | null;
        break;
      case 'is_on_break':
        out.is_on_break = validBoolean(value, '휴식 여부');
        break;
      case 'is_blacklisted':
        out.is_blacklisted = validBoolean(value, '블랙리스트 여부');
        break;
      case 'memo':
        out.memo = validText(value, '메모');
        break;
      case 'blacklist_reason':
        out.blacklist_reason = validText(value, '제명 사유');
        break;
      case 'discord_id':
        if (typeof value !== 'string' || (value !== '' && !DISCORD_ID_PATTERN.test(value))) {
          throw new ValidationError('디스코드 ID 형식이 올바르지 않습니다.');
        }
        out.discord_id = value;
        break;
      default:
        // id, created_at 등 수정 불가 필드는 무시
        break;
    }
  }

  return out;
}

/** 닉네임 중복 검사 (대소문자 무시) — 문서 수만큼 읽기 발생 */
async function assertNicknameAvailable(nickname: string, excludeId?: string): Promise<void> {
  const snap = await getAdminDb().collection(COLLECTION).select('nickname').get();
  const lower = nickname.toLowerCase();
  const isDuplicate = snap.docs.some(
    (d) => d.id !== excludeId && String(d.get('nickname') ?? '').toLowerCase() === lower,
  );
  if (isDuplicate) throw new ValidationError(`'${nickname}' 닉네임은 이미 등록되어 있습니다! 🌰`);
}

/** 기록용: 무엇이 어떻게 바뀌었는지. 메모는 길어서 바뀐 사실만 남김 */
function describeChanges(before: GuildMember, patch: MemberPatch): string {
  const show = (v: unknown) => (v === undefined || v === null || v === '' ? '없음' : String(v));
  const lines: string[] = [];
  const add = (label: string, from: unknown, to: unknown) => {
    if (to !== undefined && show(from) !== show(to)) lines.push(`${label} ${show(from)} → ${show(to)}`);
  };
  add('닉네임', before.nickname, patch.nickname);
  add('등급', before.rank, patch.rank);
  add('경고', before.warning_count, patch.warning_count);
  add('디스코드 ID', before.discord_id, patch.discord_id);
  add('등업 대기일', before.custom_req_days, patch.custom_req_days);
  if (patch.is_on_break !== undefined && patch.is_on_break !== !!before.is_on_break) lines.push(patch.is_on_break ? '휴식 시작' : '휴식 종료');
  add('복귀 예정일', before.break_end_date, patch.break_end_date);
  if (patch.is_blacklisted !== undefined && patch.is_blacklisted !== !!before.is_blacklisted) {
    lines.push(patch.is_blacklisted ? '블랙리스트 등록' : '블랙리스트 해제');
  }
  add('제명 사유', before.blacklist_reason, patch.blacklist_reason);
  if (patch.memo !== undefined && patch.memo !== (before.memo ?? '')) lines.push('메모 수정');
  return lines.join('\n');
}

// ───────────── 액션 ─────────────

export async function listMembers(): Promise<ActionResult<GuildMember[]>> {
  return run(async () => {
    const snap = await getAdminDb().collection(COLLECTION).orderBy('joined_at', 'desc').get();
    return snap.docs.map(toMember);
  });
}

export async function addMember(input: NewMemberInput): Promise<ActionResult<GuildMember>> {
  return run(async (admin) => {
    const nickname = validNickname(input?.nickname);
    const joinedAt = validDate(input?.joined_at, '가입일', false);
    await assertNicknameAvailable(nickname);

    const data = {
      nickname,
      rank: '새싹' as const,
      joined_at: joinedAt,
      warning_count: 0,
      is_on_break: false,
      promotion_status: (getDaysSinceJoined(joinedAt) >= 30 ? '조건 충족' : '등업 대기') as GuildMember['promotion_status'],
      created_at: new Date().toISOString(),
    };

    const db = getAdminDb();
    const ref = db.collection(COLLECTION).doc();
    const batch = db.batch();
    batch.create(ref, data);
    addAdminLog(batch, admin, { area: '길드원', action: '길드원 등록', targetId: ref.id, targetName: nickname, detail: `가입일 ${joinedAt}` });
    await batch.commit();
    return { id: ref.id, ...data };
  });
}

/** 읽기 → 변경 → 기록을 한 트랜잭션으로 처리 (동시에 눌러도 값과 기록이 꼬이지 않음) */
async function changeMember(
  admin: AdminSession,
  id: string,
  build: (member: GuildMember) => { patch: MemberPatch; action: string; detail?: string },
): Promise<GuildMember> {
  const ref = memberRef(id);
  return getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ValidationError('길드원을 찾을 수 없습니다.');
    const member = toMember(snap);
    const { patch, action, detail } = build(member);
    tx.update(ref, { ...patch });
    addAdminLog(tx, admin, {
      area: '길드원', action, targetId: id, targetName: patch.nickname ?? member.nickname, detail: detail ?? describeChanges(member, patch),
    });
    return { ...member, ...patch };
  });
}

export async function updateMember(id: string, patch: MemberPatch): Promise<ActionResult<GuildMember>> {
  return run(async (admin) => {
    const clean = sanitizePatch(patch);
    if (Object.keys(clean).length === 0) throw new ValidationError('변경할 내용이 없습니다.');
    if (clean.nickname) await assertNicknameAvailable(clean.nickname, id);
    return changeMember(admin, id, () => ({ patch: clean, action: clean.rank ? '등급 변경' : '정보 수정' }));
  });
}

export async function promoteMember(id: string): Promise<ActionResult<GuildMember>> {
  return run((admin) =>
    changeMember(admin, id, (member) => {
      const promo = getPromotionInfo(member.rank, member.custom_req_days);
      if (!promo) throw new ValidationError('더 이상 승급할 수 없는 등급입니다.');
      return {
        patch: { rank: promo.nextRank, promotion_status: '등업 완료', last_promoted_at: todayKST() },
        action: '승급',
      };
    }),
  );
}

export async function changeWarning(id: string, delta: number): Promise<ActionResult<GuildMember>> {
  return run(async (admin) => {
    if (delta !== 1 && delta !== -1) throw new ValidationError('잘못된 요청입니다.');
    return changeMember(admin, id, (member) => ({
      patch: { warning_count: Math.max(0, Number(member.warning_count ?? 0) + delta) },
      action: delta > 0 ? '경고 추가' : '경고 감소',
    }));
  });
}

export async function deleteMember(id: string): Promise<ActionResult<string>> {
  return run(async (admin) => {
    const ref = memberRef(id);
    await getAdminDb().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return; // 다른 관리자가 이미 삭제함
      const m = toMember(snap);
      tx.delete(ref);
      addAdminLog(tx, admin, {
        area: '길드원', action: '길드원 삭제', targetId: id, targetName: m.nickname,
        detail: `${m.rank} · 가입 ${m.joined_at} · 경고 ${m.warning_count ?? 0}회`,
      });
    });
    return id;
  });
}
