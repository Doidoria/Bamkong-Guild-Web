// app/api/cron/auction/schedule.ts
/** 서리꽃 빙도 옥션 시간표 (한국 시간, HH:mm) — 입장은 시작 2분 전부터 */
export const AUCTION_EVENT_NAME = '서리꽃 빙도 옥션';

export interface AuctionSlot {
  entryFrom: string; // 입장 가능 시작
  start: string; // 옥션 시작 (= 입장 마감)
  rewardDeadline: string; // 보상 수령 마감
}

export const AUCTION_SLOTS: readonly AuctionSlot[] = [
  { entryFrom: '00:23', start: '00:25', rewardDeadline: '01:18' },
  { entryFrom: '06:53', start: '06:55', rewardDeadline: '07:48' },
  { entryFrom: '09:23', start: '09:25', rewardDeadline: '10:18' },
  { entryFrom: '11:53', start: '11:55', rewardDeadline: '12:48' },
  { entryFrom: '14:23', start: '14:25', rewardDeadline: '15:18' },
  { entryFrom: '16:53', start: '16:55', rewardDeadline: '17:48' },
  { entryFrom: '19:23', start: '19:25', rewardDeadline: '20:18' },
  { entryFrom: '21:53', start: '21:55', rewardDeadline: '22:48' },
];

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** 현재 한국 시간(분) 기준으로 아직 시작하지 않은 가장 가까운 회차 (자정 넘김 처리) */
export function getUpcomingSlot(now: Date = new Date()): AuctionSlot {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const nowMinutes = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  return AUCTION_SLOTS.find((slot) => toMinutes(slot.start) >= nowMinutes) ?? AUCTION_SLOTS[0];
}
