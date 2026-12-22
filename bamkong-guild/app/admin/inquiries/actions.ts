// app/admin/inquiries/actions.ts
'use server';

import { getAdminDb } from '@/app/lib/firebaseAdmin';
import { addAdminLog } from '@/app/lib/adminLog';
import { runAdminAction, assertDocId, ValidationError, type ActionResult } from '@/app/lib/adminAction';
import { COLLECTIONS, INQUIRY_STATUSES, type InquiryPage, type InquiryStatus, type ListParams } from '@/app/inquiry/types';
import { fetchInquiryPage, parseListParams } from '@/app/inquiry/inquiryStore';

export async function listInquiriesForAdmin(params: ListParams): Promise<ActionResult<InquiryPage>> {
  return runAdminAction(() => fetchInquiryPage(parseListParams(params), null), 'admin inquiry list');
}

export async function setInquiryStatus(
  inquiryId: string,
  status: InquiryStatus,
): Promise<ActionResult<InquiryStatus>> {
  return runAdminAction(async (admin) => {
    const id = assertDocId(inquiryId, '문의 ID');
    const next = INQUIRY_STATUSES.find((s) => s === status);
    if (!next) throw new ValidationError('잘못된 상태입니다.');

    const ref = getAdminDb().collection(COLLECTIONS.inquiries).doc(id);
    await getAdminDb().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new ValidationError('삭제된 문의입니다.');
      tx.update(ref, { status: next });
      addAdminLog(tx, admin, {
        area: '문의함', action: '처리 상태 변경', targetId: id, targetName: String(snap.get('title') ?? ''), detail: `${snap.get('status')} → ${next}`,
      });
    });
    return next;
  }, 'admin inquiry status');
}

/** 문의 + 반응 기록을 한 번에 삭제 */
export async function deleteInquiry(inquiryId: string): Promise<ActionResult<null>> {
  return runAdminAction(async (admin) => {
    const id = assertDocId(inquiryId, '문의 ID');
    const db = getAdminDb();

    const ref = db.collection(COLLECTIONS.inquiries).doc(id);
    const [inquiry, reactions] = await Promise.all([
      ref.get(),
      db.collection(COLLECTIONS.reactions).where('inquiryId', '==', id).select().get(),
    ]);

    const batch = db.batch();
    batch.delete(ref);
    if (inquiry.exists) {
      // 삭제한 문의의 본문은 기록에 남기지 않음 (제목과 분류만)
      addAdminLog(batch, admin, {
        area: '문의함', action: '문의 삭제', targetId: id, targetName: String(inquiry.get('title') ?? ''), detail: String(inquiry.get('category') ?? ''),
      });
    }
    reactions.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();

    return null;
  }, 'admin inquiry delete');
}