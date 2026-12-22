// app/admin/utils.ts
import type { GuildMember } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 한국 시간 기준 YYYY-MM-DD (toISOString()만 쓰면 오전 9시 전에는 어제 날짜가 됨) */
export function todayKST(): string {
  return new Date(Date.now() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 날짜 문자열을 한국 날짜(YYYY-MM-DD)로 통일. 읽을 수 없으면 빈 문자열 */
export function toKstDate(value?: string): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? '' : new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 오늘까지 지난 일수 (오늘이면 0일). 서버(UTC)와 브라우저에서 결과가 같도록 한국 날짜끼리 비교 */
function daysSince(value: string): number {
  const date = toKstDate(value);
  if (!date) return 0;
  return Math.max(0, Math.round((Date.parse(todayKST()) - Date.parse(date)) / DAY_MS));
}

export const getDaysSinceJoined = (joinedAt: string) => daysSince(joinedAt);

export const getDaysSinceLastPromotion = (joinedAt: string, lastPromotedAt?: string) => daysSince(lastPromotedAt || joinedAt);

const PROMOTION_RULES: Partial<Record<GuildMember['rank'], { nextRank: GuildMember['rank']; days: number }>> = {
  새싹: { nextRank: '밤콩', days: 1 },
  밤콩: { nextRank: '알밤콩', days: 30 },
  알밤콩: { nextRank: '명예 밤콩', days: 90 },
  // '명예 밤콩', '부대장'은 자동 계산 제외
};

export function getPromotionInfo(rank: GuildMember['rank'], customReqDays?: number | null) {
  const rule = PROMOTION_RULES[rank];
  if (!rule) return null;
  // 직접 지정한 대기일이 있으면 그 값을, 없으면 기본값 사용
  return { nextRank: rule.nextRank, reqDays: customReqDays && customReqDays > 0 ? customReqDays : rule.days };
}

/** 통계·필터·목록·CSV가 모두 이 함수로 판정 (한 곳에서만 계산해야 숫자가 어긋나지 않음) */
export function getPromotionStatus(member: GuildMember) {
  const info = getPromotionInfo(member.rank, member.custom_req_days);
  if (!info) return null;
  const elapsed = getDaysSinceLastPromotion(member.joined_at, member.last_promoted_at);
  const daysLeft = Math.max(0, info.reqDays - elapsed);
  return { ...info, elapsed, daysLeft, eligible: daysLeft === 0 && !member.is_blacklisted };
}

/** 휴식 중인데 복귀 예정일이 지났는지 */
export function isBreakOverdue(member: GuildMember): boolean {
  const end = toKstDate(member.break_end_date);
  return member.is_on_break && end !== '' && end < todayKST();
}

export const RANK_META: Record<GuildMember['rank'], { emoji: string; weight: number; tone: string }> = {
  새싹: { emoji: '🌱', weight: 1, tone: 'text-emerald-300' },
  밤콩: { emoji: '🫘', weight: 2, tone: 'text-amber-300' },
  알밤콩: { emoji: '🌰', weight: 3, tone: 'text-orange-300' },
  '명예 밤콩': { emoji: '👑', weight: 4, tone: 'text-violet-300' },
  부대장: { emoji: '⭐', weight: 5, tone: 'text-yellow-300' },
};

export const RANKS = Object.keys(RANK_META) as GuildMember['rank'][];
