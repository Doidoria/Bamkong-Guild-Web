// app/game/growthConfig.ts
// 클라이언트·서버 공용 상수/타입. ⚠️ 서버 전용 모듈(firebase-admin 등)을 import하지 말 것

/** 기본 최대 행동력 (Lv.270 혜택 전) */
export const MAX_AP = 15;
export const MAX_LEVEL = 300;
export const EVOLUTION_LEVEL = 100;
/** 이 레벨부터 초월 구간 (10레벨마다 특별 보상) */
export const TRANSCEND_LEVEL = 200;
/** 랜덤 박스(가구) 보상은 110 ~ 300, 10레벨마다 1개 (초월 보상과 별도). 첫 방문 1개 + 20개 = 랜덤 가구 21종 */
export const BOX_LEVEL_START = 110;
export const BOX_LEVEL_END = MAX_LEVEL;
export const AP_RECHARGE_MS = 10 * 60 * 1000;
export const LEVEL_BOX_ITEM = 'random_box_01';

/**
 * 레벨업에 필요한 경험치
 * - 1~99: 100 / 100~199: 200
 * - 200~299(초월): 200에서 레벨마다 +5 → 299레벨 700
 */
export function getMaxExp(level: number): number {
  if (level >= TRANSCEND_LEVEL) return 200 + (level - TRANSCEND_LEVEL + 1) * 5;
  return level >= EVOLUTION_LEVEL ? 200 : 100;
}

// ───── 초월 보상 (Lv.210 ~ 300, 10레벨마다) ─────
// 대부분 레벨만으로 판정하는 상시 혜택이라 DB에 따로 저장하지 않음.
// 한 번만 지급하는 보상(포인트·가구)은 성장 문서의 perkClaims에 지급한 레벨을 기록.
export type PerkId =
  | 'title'
  | 'firefly'
  | 'sakura'
  | 'extraPlay'
  | 'starlight'
  | 'goldName'
  | 'apBoost'
  | 'nightEdition'
  | 'rainbow'
  | 'legend';

export interface LevelPerk {
  level: number;
  id: PerkId;
  emoji: string;
  name: string;
  desc: string;
}

/** Lv.210 축하 포인트: 상점 스페셜 외형(5,000P) 하나를 살 수 있는 만큼 */
export const TRANSCEND_POINT_BONUS = 5000;
export const BOOSTED_MAX_AP = 20;
export const EXTRA_SCORE_PLAYS = 1;

export const LEVEL_PERKS: readonly LevelPerk[] = [
  { level: 210, id: 'title', emoji: '⭐', name: '초월 밤콩', desc: `칭호 "⭐ 초월 밤콩" + 레벨 앞 ★ 표시 + ${TRANSCEND_POINT_BONUS.toLocaleString()}P` },
  { level: 220, id: 'firefly', emoji: '✨', name: '반딧불 오라', desc: '밤콩이 주변을 반딧불이 맴돌아요 (온실·내 방·오락실)' },
  { level: 230, id: 'sakura', emoji: '🌸', name: '벚꽃 에디션 가구', desc: '벚꽃 침대·벚꽃 러그·벚꽃 옷장 3종' },
  { level: 240, id: 'extraPlay', emoji: '🎟️', name: '오락실 도전 +1', desc: `오락실 점수 게임 전부 하루 ${EXTRA_SCORE_PLAYS}회 더` },
  { level: 250, id: 'starlight', emoji: '🌟', name: '별빛 외형', desc: '모든 외형에 반짝임 효과 + 방 효과 "별빛 천장"' },
  { level: 260, id: 'goldName', emoji: '🏅', name: '황금 이름표', desc: '랭킹에서 금색 닉네임 + 아바타 테두리' },
  { level: 270, id: 'apBoost', emoji: '⚡', name: '행동력 확장', desc: `최대 행동력 ${MAX_AP} → ${BOOSTED_MAX_AP}` },
  { level: 280, id: 'nightEdition', emoji: '🌙', name: '밤하늘 에디션 가구', desc: '밤하늘 침대·러그·의자 3종 + 방 효과 "눈 내리는 방"' },
  { level: 290, id: 'rainbow', emoji: '🌈', name: '무지개 오라', desc: '무지개 오라 + 내 방에서 걸을 때 발자국' },
  { level: 300, id: 'legend', emoji: '👑', name: '전설의 밤콩', desc: '칭호 "👑 전설의 밤콩" + 마스터 명예의 전당 + 황금 테두리' },
];

export function perkLevel(id: PerkId): number {
  return LEVEL_PERKS.find((p) => p.id === id)?.level ?? Infinity;
}

export function hasPerk(level: number, id: PerkId): boolean {
  return level >= perkLevel(id);
}

/** 정확히 이 레벨에서 열리는 보상 (레벨업 연출용) */
export function perkAt(level: number): LevelPerk | null {
  return LEVEL_PERKS.find((p) => p.level === level) ?? null;
}

/** 한 번만 지급하는 보상: 레벨 → 지급 내용 */
export const EDITION_FURNITURE = {
  sakura: ['bed_sakura', 'rug_sakura', 'closet_sakura'],
  nightEdition: ['bed_night', 'rug_night', 'chair_night'],
} as const;

export interface OneTimeGrant {
  level: number;
  points?: number;
  furniture?: readonly string[];
}

export const ONE_TIME_GRANTS: readonly OneTimeGrant[] = [
  { level: perkLevel('title'), points: TRANSCEND_POINT_BONUS },
  { level: perkLevel('sakura'), furniture: EDITION_FURNITURE.sakura },
  { level: perkLevel('nightEdition'), furniture: EDITION_FURNITURE.nightEdition },
];

export function maxApFor(level: number): number {
  return hasPerk(level, 'apBoost') ? BOOSTED_MAX_AP : MAX_AP;
}

/** 칭호: 200 밤콩 마스터 → 210 초월 밤콩 → 300 전설의 밤콩 */
export function titleFor(level: number): string | null {
  if (hasPerk(level, 'legend')) return '👑 전설의 밤콩';
  if (hasPerk(level, 'title')) return '⭐ 초월 밤콩';
  if (level >= TRANSCEND_LEVEL) return '🌰 밤콩 마스터';
  return null;
}

/** 210부터 레벨 앞에 ★ */
export function formatLevel(level: number): string {
  return hasPerk(level, 'title') ? `★ Lv.${level}` : `Lv.${level}`;
}

/** 캐릭터 오라 단계: 0 없음 / 1 반딧불 / 2 반딧불 + 별빛 / 3 무지개 + 별빛 */
export type AuraTier = 0 | 1 | 2 | 3;
export function auraTierFor(level: number): AuraTier {
  if (hasPerk(level, 'rainbow')) return 3;
  if (hasPerk(level, 'starlight')) return 2;
  if (hasPerk(level, 'firefly')) return 1;
  return 0;
}

/** 내 방 효과 */
export type RoomEffectId = 'none' | 'starlight' | 'snow';
export const ROOM_EFFECTS: readonly { id: RoomEffectId; name: string; perk: PerkId | null }[] = [
  { id: 'none', name: '효과 없음', perk: null },
  { id: 'starlight', name: '별빛 천장', perk: 'starlight' },
  { id: 'snow', name: '눈 내리는 방', perk: 'nightEdition' },
];

export function canUseRoomEffect(level: number, id: RoomEffectId): boolean {
  const effect = ROOM_EFFECTS.find((e) => e.id === id);
  return !!effect && (effect.perk === null || hasPerk(level, effect.perk));
}

// ───── 성장 행동 ─────
export const GROWTH_ACTIONS = {
  water: { exp: 10, cost: 1 },
  sun: { exp: 22, cost: 2 },
  fertilizer: { exp: 35, cost: 3 },
} as const;
export type GrowthActionId = keyof typeof GROWTH_ACTIONS;

// ───── 하루 1회 미니게임 ─────
export const DAILY_MINIGAMES = ['roulette', 'dice', 'card'] as const;
export type DailyMinigameId = (typeof DAILY_MINIGAMES)[number];
export const ROULETTE_SECTIONS = [0, 1, 0, 2, 0, 3] as const;
export const CARD_REWARDS = [0, 1, 2, 3] as const;

export function getDiceReward(sum: number): number {
  if (sum >= 11) return 3;
  if (sum >= 9) return 2;
  if (sum >= 6) return 1;
  return 0;
}

export type MinigameOutcome =
  | { gameId: 'roulette'; reward: number; sectionIndex: number }
  | { gameId: 'dice'; reward: number; dice: [number, number] }
  | { gameId: 'card'; reward: number };

// ───── 점수형 미니게임 ─────
/**
 * maxPointsPerSec: 서버가 "경과 시간 × 이 값"을 넘는 점수는 잘라냄.
 * 게임 루프가 requestAnimationFrame(화면 주사율) 기준이라 144Hz 모니터는 60Hz보다 빨리 쌓이므로 여유 있게 설정
 * (60Hz 기준 도토리 초당 3P, 달려라 밤콩 초당 0.6P)
 * - 도토리 쌓기: 한 층에 최소 약 0.4초(블록이 화면 끝에서 출발) × 층당 최대 3P → 초당 약 7.5P
 * - 밤콩 찾기: 45초 제한, 동시에 최대 3마리 × 황금 밤콩 5P → 실제로는 초당 4P 안팎
 */
export const SCORE_GAMES = {
  acorn: { dailyLimit: 5, maxPoints: 200, maxPointsPerSec: 9 },
  dash: { dailyLimit: 5, maxPoints: 200, maxPointsPerSec: 2 },
  stack: { dailyLimit: 5, maxPoints: 200, maxPointsPerSec: 8 },
  mole: { dailyLimit: 5, maxPoints: 200, maxPointsPerSec: 8 },
} as const;
export type ScoreGameId = keyof typeof SCORE_GAMES;
export const SCORE_GAME_IDS = Object.keys(SCORE_GAMES) as ScoreGameId[];

/** 레벨에 따른 하루 도전 횟수 (Lv.240부터 +1) */
export function scoreDailyLimit(gameId: ScoreGameId, level: number): number {
  return SCORE_GAMES[gameId].dailyLimit + (hasPerk(level, 'extraPlay') ? EXTRA_SCORE_PLAYS : 0);
}

/** 성장 문서에서 게임별 오늘 도전 기록 필드 (서버·관리자 초기화 공용) */
export const SCORE_HISTORY_FIELD: Record<ScoreGameId, string> = {
  acorn: 'acornPlayHistory',
  dash: 'dashPlayHistory',
  stack: 'stackPlayHistory',
  mole: 'molePlayHistory',
};

// ───── 진화 ─────
export const EVOLUTION_IDS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** 외형 최대 번호 (상점·옷장·관리자 '전체 해금' 공용). 1~8은 진화형, 9부터는 상점 전용 */
export const MAX_SKIN_ID = 15;

// ───── 상점 (화면과 서버가 같은 목록 사용) ─────
export interface ApShopItem {
  id: string;
  name: string;
  ap: number;
  cost: number;
  color: string;
  shadow: string;
}

export interface SkinShopItem {
  id: string;
  skinNumber: number;
  name: string;
  cost: number;
  src: string;
}

export const AP_ITEMS: readonly ApShopItem[] = [
  { id: 'ap_1', name: '한 모금 드링크', ap: 1, cost: 100, color: 'from-emerald-500 to-teal-600', shadow: 'shadow-emerald-900/50' },
  { id: 'ap_2', name: '작은 드링크', ap: 2, cost: 200, color: 'from-cyan-500 to-blue-600', shadow: 'shadow-cyan-900/50' },
  { id: 'ap_3', name: '일반 드링크', ap: 3, cost: 300, color: 'from-blue-600 to-indigo-600', shadow: 'shadow-blue-900/50' },
  { id: 'ap_5', name: '큰 드링크', ap: 5, cost: 490, color: 'from-indigo-500 to-purple-600', shadow: 'shadow-indigo-900/50' },
  { id: 'ap_10', name: '메가 드링크', ap: 10, cost: 980, color: 'from-purple-600 to-fuchsia-600', shadow: 'shadow-purple-900/50' },
  { id: 'ap_15', name: '기적의 엘릭서', ap: 15, cost: 1450, color: 'from-rose-500 to-pink-600', shadow: 'shadow-rose-900/50' },
];

export const SKIN_ITEMS: readonly SkinShopItem[] = Array.from({ length: MAX_SKIN_ID }, (_, i) => i + 1).map((n) => ({
  id: `final-${n}`,
  skinNumber: n,
  name: `스페셜 외형 ${n}`,
  cost: 5000,
  src: `/images/evolutions/final-${n}.png`,
}));

// ───── 액션 응답 타입 ─────
export interface GrowthProfile {
  id: string;
  name: string;
  image: string;
  guildNickname?: string;
}

export interface GrowthSnapshot {
  level: number;
  exp: number;
  ap: number;
  /** AP 회복 기준 시각(ms) */
  apUpdatedAt: number;
  gamePoints: number;
  inventory: string[];
  isEvolved: boolean;
  evolutionId: number | null;
  /** 지금 입은 외형 번호 (옷장에서 고른 것, 없으면 처음 진화형). 진화 전이면 null */
  skinId: number | null;
  playedGames: Record<DailyMinigameId, boolean>;
  scorePlays: Record<ScoreGameId, number>;
}

export interface GrowthUpdate<T> {
  growth: GrowthSnapshot;
  result: T;
}