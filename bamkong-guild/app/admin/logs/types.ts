// app/admin/logs/types.ts
export const LOG_AREAS = ['길드원', '게임', '이벤트', '문의함'] as const;
export type LogArea = (typeof LOG_AREAS)[number];

export interface AdminLog {
  id: string;
  at: number; // ms
  adminName: string;
  area: LogArea;
  action: string;
  targetName: string;
  detail: string;
}
