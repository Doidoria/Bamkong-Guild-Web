// app/admin/logs/LogList.tsx
'use client';

import { useState } from 'react';
import { History } from 'lucide-react';
import { formatKstDateTime } from '@/app/inquiry/types';
import { safeAction } from '../safeAction';
import { BUTTON } from '../components/ui';
import { listTargetLogs } from './actions';
import type { AdminLog } from './types';

export function LogTime({ at }: { at: number }) {
  const iso = new Date(at).toISOString();
  return <time dateTime={iso} className="text-xs text-stone-400 tabular-nums">{formatKstDateTime(iso)}</time>;
}

/** 상세 창 안에서 한 사람의 변경 기록만 보기. 눌렀을 때만 조회해서 읽기를 아낌 */
export function TargetLogs({ targetId }: { targetId: string }) {
  const [logs, setLogs] = useState<AdminLog[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    const result = await safeAction(() => listTargetLogs(targetId));
    setLoading(false);
    if (result.ok) setLogs(result.data);
    else setError(result.message);
  };

  return (
    <section aria-label="변경 기록" className="mt-5 pt-4 border-t border-white/[0.08]">
      <button type="button" onClick={load} disabled={loading} className={`${BUTTON.neutral} w-full`}>
        <History className="w-4 h-4" aria-hidden />
        {loading ? '불러오는 중...' : logs ? '변경 기록 다시 불러오기' : '변경 기록 보기'}
      </button>
      {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
      {logs && (
        <ul className="mt-2 divide-y divide-white/[0.06]">
          {logs.length === 0 && <li className="py-4 text-center text-sm text-stone-400">아직 남은 기록이 없습니다.</li>}
          {logs.map((log) => (
            <li key={log.id} className="py-3">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-stone-100">
                {log.action} <LogTime at={log.at} />
              </p>
              {log.detail && <p className="mt-1 text-[13px] text-stone-300 whitespace-pre-line break-words">{log.detail}</p>}
              <p className="mt-1 text-xs text-stone-400">{log.adminName}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
