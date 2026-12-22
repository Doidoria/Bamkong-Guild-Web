// app/admin/logs/actions.ts
'use server';

import { Timestamp, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { getAdminDb } from '@/app/lib/firebaseAdmin';
import { ADMIN_LOGS } from '@/app/lib/adminLog';
import { assertDocId, runAdminAction, ValidationError, type ActionResult } from '@/app/lib/adminAction';
import type { AdminLog, LogArea } from './types';

const PAGE_SIZE = 30;

function toLog(d: QueryDocumentSnapshot): AdminLog {
  const at: unknown = d.get('at');
  return {
    id: d.id,
    at: at instanceof Timestamp ? at.toMillis() : 0,
    adminName: String(d.get('adminName') ?? ''),
    area: d.get('area') as LogArea,
    action: String(d.get('action') ?? ''),
    targetName: String(d.get('targetName') ?? ''),
    detail: String(d.get('detail') ?? ''),
  };
}

/** 최근 기록부터 30건씩. before: 직전 페이지 마지막 기록의 시각(ms) */
export async function listAdminLogs(before: number | null): Promise<ActionResult<{ logs: AdminLog[]; hasMore: boolean }>> {
  return runAdminAction(async () => {
    if (before !== null && !Number.isFinite(before)) throw new ValidationError('잘못된 요청입니다.');
    let query = getAdminDb().collection(ADMIN_LOGS).orderBy('at', 'desc');
    if (before !== null) query = query.startAfter(Timestamp.fromMillis(before));
    const snap = await query.limit(PAGE_SIZE + 1).get();
    return { logs: snap.docs.slice(0, PAGE_SIZE).map(toLog), hasMore: snap.docs.length > PAGE_SIZE };
  }, 'admin logs');
}

/** 한 사람에 대한 기록 전체. 정렬을 메모리에서 하므로 복합 인덱스가 필요 없음 */
export async function listTargetLogs(targetId: string): Promise<ActionResult<AdminLog[]>> {
  return runAdminAction(async () => {
    const id = assertDocId(targetId, '대상 ID');
    const snap = await getAdminDb().collection(ADMIN_LOGS).where('targetId', '==', id).get();
    return snap.docs.map(toLog).sort((a, b) => b.at - a.at);
  }, 'admin target logs');
}
