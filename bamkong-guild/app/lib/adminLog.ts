// app/lib/adminLog.ts
// ⚠️ 'use server'를 붙이지 않음: 액션 내부용 헬퍼 (외부에서 기록을 만들거나 지울 수 없어야 함)
import { Timestamp, type DocumentData, type DocumentReference } from 'firebase-admin/firestore';
import type { AdminSession } from '@/app/lib/auth';
import { getAdminDb } from '@/app/lib/firebaseAdmin';
import type { LogArea } from '@/app/admin/logs/types';

export const ADMIN_LOGS = 'admin_logs';

export interface LogInput {
  area: LogArea;
  action: string;
  targetId: string;
  targetName: string;
  detail?: string;
}

/** Transaction과 WriteBatch 둘 다 받을 수 있는 최소 형태 */
interface LogWriter {
  create(ref: DocumentReference<DocumentData>, data: DocumentData): unknown;
}

/**
 * 관리자 작업 기록 추가. 실제 변경과 같은 트랜잭션/배치에 넣어서
 * "변경은 됐는데 기록이 없음"이나 그 반대가 생기지 않게 함
 */
export function addAdminLog(writer: LogWriter, admin: AdminSession, input: LogInput): void {
  writer.create(getAdminDb().collection(ADMIN_LOGS).doc(), {
    at: Timestamp.now(),
    adminId: admin.discordId,
    adminName: admin.name ?? admin.discordId,
    area: input.area,
    action: input.action,
    targetId: input.targetId,
    targetName: input.targetName || '(이름 없음)', // undefined면 Firestore가 저장을 거부함
    detail: input.detail ?? '',
  });
}
