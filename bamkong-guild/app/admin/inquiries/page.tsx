// app/admin/inquiries/page.tsx
'use client';

import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Moon, Sun, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import AdminShell from '../components/AdminShell';
import { useConfirm } from '../components/AdminDialog';
import { BUTTON, EmptyState, FIELD, LoadingRows, PANEL, RefreshButton } from '../components/ui';
import { useThemePreference } from './useThemePreference';
import { deleteInquiry, listInquiriesForAdmin, setInquiryStatus } from './actions';
import {
  DEFAULT_LIST_PARAMS, INQUIRY_STATUSES, formatKstDateTime,
  type InquiryPage, type InquiryStatus, type ListParams,
} from '@/app/inquiry/types';
import { CategoryBadge } from '@/app/inquiry/components/badges';
import ListControls from '@/app/inquiry/components/ListControls';
import Pagination from '@/app/inquiry/components/Pagination';

export default function AdminInquiriesPage() {
  const [data, setData] = useState<InquiryPage | null>(null);
  const [params, setParams] = useState<ListParams>(DEFAULT_LIST_PARAMS);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isLoading, startLoading] = useTransition();
  const [failed, setFailed] = useState(false);
  const [theme, setTheme] = useThemePreference();
  const { confirm, confirmDialog } = useConfirm();

  const load = (next: ListParams) => {
    startLoading(async () => {
      try {
        const res = await listInquiriesForAdmin(next);
        if (!res.ok) {
          setFailed(true);
          toast.error(res.message);
          return;
        }
        setFailed(false);
        setParams({ ...next, page: res.data.page });
        setData(res.data);
      } catch {
        setFailed(true);
        toast.error('목록을 불러오지 못했습니다.');
      }
    });
  };

  useEffect(() => {
    load(DEFAULT_LIST_PARAMS);
    // 첫 진입 시 한 번만 조회
  }, []);

  const handleStatus = async (id: string, status: InquiryStatus) => {
    setBusyId(id);
    try {
      const res = await setInquiryStatus(id, status);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setData((prev) =>
        prev ? { ...prev, items: prev.items.map((i) => (i.id === id ? { ...i, status: res.data } : i)) } : prev,
      );
      toast.success(`'${res.data}'(으)로 변경했습니다.`);
    } catch {
      toast.error('상태를 변경하지 못했습니다.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    const ok = await confirm({ title: '이 문의를 삭제할까요?', message: `"${title}"\n반응 기록도 함께 삭제되고 되돌릴 수 없습니다.`, confirmLabel: '삭제', danger: true });
    if (!ok) return;
    setBusyId(id);
    try {
      const res = await deleteInquiry(id);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success('삭제했습니다.');
      load(params); // 페이지 개수가 바뀔 수 있어 다시 조회
    } catch {
      toast.error('삭제하지 못했습니다.');
    } finally {
      setBusyId(null);
    }
  };

  const isDark = theme === 'dark';

  return (
    <AdminShell
      theme={theme}
      title="익명 문의함"
      description="작성자 정보는 저장되지 않아 관리자도 누가 썼는지 알 수 없습니다."
      actions={
        <>
          <button type="button" onClick={() => setTheme(isDark ? 'light' : 'dark')} className={BUTTON.neutral}>
            {isDark ? <Sun className="w-4 h-4" aria-hidden /> : <Moon className="w-4 h-4" aria-hidden />}
            {isDark ? '밝은 화면' : '어두운 화면'}
          </button>
          <RefreshButton busy={isLoading} onClick={() => load(params)} />
        </>
      }
    >
      <ListControls
        category={params.category}
        sort={params.sort}
        disabled={isLoading}
        onChange={(patch) => load({ ...params, ...patch })}
      />

      {!data ? (
        <div className={PANEL}>
          {failed && !isLoading ? (
            <EmptyState message="문의 목록을 불러오지 못했습니다." action={<button type="button" onClick={() => load(params)} className={BUTTON.primary}>다시 시도</button>} />
          ) : <LoadingRows rows={4} />}
        </div>
      ) : data.items.length === 0 ? (
        <div className={PANEL}><EmptyState message={params.category === '전체' ? '아직 들어온 문의가 없습니다.' : `${params.category} 문의가 없습니다.`} /></div>
      ) : (
        <ul className={`space-y-3 transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
          {data.items.map((item) => (
            <li key={item.id} className={`${PANEL} p-4 sm:p-5`}>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <CategoryBadge category={item.category} />
                <h2 className="flex-1 min-w-0 text-base sm:text-lg text-stone-50 light:text-stone-900 break-words">{item.title}</h2>
                <time dateTime={item.createdAt} className="max-sm:basis-full text-xs text-stone-400 light:text-stone-500 tabular-nums">
                  {formatKstDateTime(item.createdAt)}
                </time>
              </div>

              <p className="mt-3 max-w-[70ch] text-[15px] text-stone-300 light:text-stone-700 leading-relaxed whitespace-pre-wrap break-words">{item.content}</p>

              <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
                <div className="flex items-center gap-4 text-sm text-stone-400 light:text-stone-600 tabular-nums">
                  <span className="inline-flex items-center gap-1.5"><ThumbsUp className="w-4 h-4" aria-hidden /><span className="sr-only">공감</span>{item.up}</span>
                  <span className="inline-flex items-center gap-1.5"><ThumbsDown className="w-4 h-4" aria-hidden /><span className="sr-only">비공감</span>{item.down}</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <select
                    value={item.status}
                    disabled={busyId === item.id}
                    onChange={(e) => {
                      const next = INQUIRY_STATUSES.find((s) => s === e.target.value);
                      if (next) handleStatus(item.id, next);
                    }}
                    aria-label={`${item.title} 처리 상태`}
                    className={`${FIELD} w-32!`}
                  >
                    {INQUIRY_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button type="button" onClick={() => handleDelete(item.id, item.title)} disabled={busyId === item.id} className={BUTTON.danger}>
                    <Trash2 className="w-4 h-4" aria-hidden /> 삭제
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {data && <Pagination page={data.page} totalPages={data.totalPages} disabled={isLoading} onChange={(page) => load({ ...params, page })} />}
      {confirmDialog}
    </AdminShell>
  );
}
