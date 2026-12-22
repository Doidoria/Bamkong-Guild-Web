// app/admin/game/types.ts
// 게임 쪽 설정과 같은 값을 쓰도록 다시 내보냄 (값을 두 곳에서 따로 관리하지 않음)
export { MAX_AP, MAX_LEVEL, EVOLUTION_LEVEL, maxApFor } from '@/app/game/growthConfig';
import { EVOLUTION_LEVEL, TRANSCEND_LEVEL } from '@/app/game/growthConfig';

export const MIN_LEVEL = 1;

/** 상품권(현실 보상)을 주는 레벨. RewardModal의 MILESTONES와 같은 기준 */
export const VOUCHER_LEVELS = [EVOLUTION_LEVEL, TRANSCEND_LEVEL] as const;
export type VoucherLevel = (typeof VOUCHER_LEVELS)[number];
/** 레벨 → 지급 표시한 시각(ms)과 관리자. 없으면 미지급 */
export type Vouchers = Partial<Record<VoucherLevel, { at: number; by: string }>>;

export interface BamkongUser {
  id: string;
  name?: string;          // NextAuth 기본 닉네임
  guildNickname?: string; // 길드 서버 별명
  globalName: string;
  level: number;
  exp: number;
  ap: number;
  gamePoints: number;
  vouchers: Vouchers;
  /** Lv.300 달성 시각(ms) — 디스코드 역할 수동 지급 확인용 */
  masterAt: number | null;
}

/** 액션 결과로 클라이언트 상태에 덮어쓸 값 */
export type GameUserPatch = Partial<Pick<BamkongUser, 'level' | 'exp' | 'ap' | 'gamePoints' | 'masterAt' | 'vouchers'>>;

export function displayName(user: Pick<BamkongUser, 'guildNickname' | 'name' | 'globalName'>): string {
  return user.guildNickname || user.name || user.globalName || '알 수 없음';
}

/** 레벨은 달성했는데 아직 상품권을 안 준 단계 */
export function unpaidVouchers(user: BamkongUser): VoucherLevel[] {
  return VOUCHER_LEVELS.filter((lv) => user.level >= lv && !user.vouchers[lv]);
}
