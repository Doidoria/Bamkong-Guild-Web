// app/admin/game/types.ts
// 게임 쪽 설정과 같은 값을 쓰도록 다시 내보냄 (값을 두 곳에서 따로 관리하지 않음)
export { MAX_AP, MAX_LEVEL, EVOLUTION_LEVEL, maxApFor } from '@/app/game/growthConfig';
export const MIN_LEVEL = 1;

export interface BamkongUser {
  id: string;
  name?: string;          // NextAuth 기본 닉네임
  guildNickname?: string; // 길드 서버 별명
  globalName: string;
  level: number;
  exp: number;
  ap: number;
  /** Lv.300 달성 시각(ms) — 디스코드 역할 수동 지급 확인용 */
  masterAt: number | null;
}

/** 액션 결과로 클라이언트 상태에 덮어쓸 값 */
export type GameUserPatch = Partial<Pick<BamkongUser, 'level' | 'exp' | 'ap'>>;

export function displayName(user: BamkongUser): string {
  return user.guildNickname || user.name || user.globalName || '알 수 없음';
}
