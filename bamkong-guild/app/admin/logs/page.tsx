// app/admin/logs/page.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { safeAction } from '../safeAction';
import AdminShell from '../components/AdminShell';
import { BUTTON, EmptyState, LoadingRows, PANEL, RefreshButton, SearchField } from '../components/ui';
import { listAdminLogs } from './actions';
import { LogTime } from './LogList';
import { LOG_AREAS, type AdminLog, type LogArea } from './types';

export default function AdminLogsPage() {
  const [logs, setLogs] = useState<AdminLog[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [area, setArea] = useState<LogArea | null>(null);
  const [query, setQuery] = useState('');

  const apply = (result: Awaited<ReturnType<typeof listAdminLogs>>, append: boolean) => {
    if (result.ok) {
      setLogs((prev) => (append ? [...(prev ?? []), ...result.data.logs] : result.data.logs));
      setHasMore(result.data.hasMore);
    } else {
      toast.error(result.message);
    }
    setLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    safeAction(() => listAdminLogs(null)).then((result) => {
      if (!cancelled) apply(result, false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchLogs = async (before: number | null) => {
    setLoading(true);
    apply(await safeAction(() => listAdminLogs(before)), before !== null);
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (logs ?? []).filter(
      (l) => (!area || l.area === area) && (!q || `${l.targetName} ${l.adminName} ${l.action}`.toLowerCase().includes(q)),
    );
  }, [logs, area, query]);

  return (
    <AdminShell
      title="작업 기록"
      description="관리자가 바꾼 내용이 자동으로 남습니다. 이 화면에서는 지우거나 고칠 수 없습니다."
      actions={<RefreshButton busy={loading} onClick={() => fetchLogs(null)} />}
    >
      <section aria-label="기록 목록" className={`${PANEL} overflow-hidden`}>
        <div className="p-3 sm:p-4 flex flex-col lg:flex-row gap-2.5 border-b border-white/[0.08]">
          <div className="flex flex-1"><SearchField value={query} onChange={setQuery} placeholder="대상, 관리자, 작업 이름 검색" /></div>
          <div role="group" aria-label="분류" className="flex gap-1.5 overflow-x-auto">
            {([null, ...LOG_AREAS] as const).map((a) => (
              <button
                key={a ?? 'all'}
                type="button"
                aria-pressed={area === a}
                onClick={() => setArea(a)}
                className={`${BUTTON.neutral} shrink-0 px-3.5! ${area === a ? 'bg-amber-500/10! border-amber-500/70! text-amber-300!' : ''}`}
              >
                {a ?? '전체'}
              </button>
            ))}
          </div>
        </div>

        {!logs ? (
          loading ? <LoadingRows /> : (
            <EmptyState message="기록을 불러오지 못했습니다." action={<button type="button" onClick={() => fetchLogs(null)} className={BUTTON.primary}>다시 시도</button>} />
          )
        ) : visible.length === 0 ? (
          <EmptyState message={logs.length === 0 ? '아직 남은 기록이 없습니다. 지금부터 하는 작업이 여기에 쌓입니다.' : '불러온 기록 중에는 조건에 맞는 것이 없습니다.'} />
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {visible.map((log) => (
              <li key={log.id} className="px-4 sm:px-5 py-3.5 grid gap-x-5 gap-y-1 md:grid-cols-[150px_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,140px)] md:items-baseline">
                <LogTime at={log.at} />
                <p className="min-w-0 text-[15px] text-stone-50 break-words">
                  {log.targetName}
                  <span className="block text-[13px] text-amber-300">{log.action}<span className="text-stone-400"> · {log.area}</span></span>
                </p>
                <p className="text-[13px] text-stone-300 whitespace-pre-line break-words empty:hidden md:empty:block">{log.detail}</p>
                <p className="text-xs text-stone-400 truncate md:text-right">{log.adminName}</p>
              </li>
            ))}
          </ul>
        )}

        {logs && hasMore && (
          <div className="p-3 sm:p-4 border-t border-white/[0.08]">
            <button type="button" disabled={loading} onClick={() => fetchLogs(logs[logs.length - 1].at)} className={`${BUTTON.neutral} w-full`}>
              {loading ? '불러오는 중...' : '이전 기록 더 보기'}
            </button>
          </div>
        )}
      </section>
    </AdminShell>
  );
}
