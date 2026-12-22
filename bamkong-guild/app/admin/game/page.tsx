// app/admin/game/page.tsx
'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Crown, Gift, Settings2, Star, Users } from 'lucide-react';
import { toast } from 'sonner';
import type { ActionResult } from '@/app/lib/adminAction';
import { getMaxExp } from '@/app/game/growthConfig';
import { safeAction } from '../safeAction';
import AdminShell from '../components/AdminShell';
import { BUTTON, EmptyState, FIELD, LoadingRows, PANEL, Pager, RefreshButton, SearchField, StatFilter } from '../components/ui';
import { listGameUsers } from './actions';
import GameUserDialog from './GameUserDialog';
import { displayName, MAX_LEVEL, MIN_LEVEL, maxApFor, unpaidVouchers, VOUCHER_LEVELS, type BamkongUser, type GameUserPatch } from './types';

const PAGE_SIZE = 10;

/** 숫자 = 그 레벨 이상, 'unpaid' = 상품권을 아직 안 준 달성자 */
type Filter = number | 'unpaid';
const matches = (u: BamkongUser, filter: Filter) => (filter === 'unpaid' ? unpaidVouchers(u).length > 0 : u.level >= filter);

const SORTS = {
  levelDesc: { label: '높은 레벨순', compare: (a: BamkongUser, b: BamkongUser) => b.level - a.level || b.exp - a.exp },
  levelAsc: { label: '낮은 레벨순', compare: (a: BamkongUser, b: BamkongUser) => a.level - b.level || a.exp - b.exp },
  apDesc: { label: '행동력 많은순', compare: (a: BamkongUser, b: BamkongUser) => b.ap - a.ap },
  apAsc: { label: '행동력 적은순', compare: (a: BamkongUser, b: BamkongUser) => a.ap - b.ap },
  nameAsc: { label: '이름순', compare: (a: BamkongUser, b: BamkongUser) => displayName(a).localeCompare(displayName(b), 'ko') },
} as const;
type SortKey = keyof typeof SORTS;

const ROW_GRID = 'md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_110px_100px] md:items-center md:gap-6';

function MeterBar({ value, max }: { value: number; max: number }) {
  return (
    <span aria-hidden className="block h-1.5 rounded-full bg-white/10 overflow-hidden">
      <span className="block h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
    </span>
  );
}

export default function AdminGameDashboard() {
  const [users, setUsers] = useState<BamkongUser[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [filter, setFilter] = useState<Filter>(MIN_LEVEL);
  const [sort, setSort] = useState<SortKey>('levelDesc');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const applyList = (result: ActionResult<BamkongUser[]>) => {
    if (result.ok) setUsers(result.data);
    else toast.error(result.message);
    setLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    safeAction(listGameUsers).then((result) => {
      if (!cancelled) applyList(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = async () => {
    setLoading(true);
    applyList(await safeAction(listGameUsers));
  };

  const visible = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return (users ?? [])
      .filter((u) => matches(u, filter) && (!q || displayName(u).toLowerCase().includes(q)))
      .sort(SORTS[sort].compare);
  }, [users, deferredQuery, filter, sort]);

  const count = (f: Filter) => users?.filter((u) => matches(u, f)).length ?? 0;
  const average = users?.length ? Math.round(users.reduce((sum, u) => sum + u.level, 0) / users.length) : 0;

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = visible.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const selected = users?.find((u) => u.id === selectedId);

  /** 전체 재조회 대신 바뀐 값만 반영 (Firestore 읽기 절감) */
  const applyPatch = (userId: string, patch: GameUserPatch) =>
    setUsers((prev) => prev?.map((u) => (u.id === userId ? { ...u, ...patch } : u)) ?? prev);

  const changeFilter = (next: Filter) => {
    setFilter(next);
    setPage(1);
  };

  return (
    <AdminShell
      title="게임 관리"
      description="행동력은 유저가 마지막으로 플레이했을 때 저장된 값입니다."
      actions={<RefreshButton busy={loading} onClick={refresh} />}
    >
      {!users ? (
        <div className={PANEL}>
          {loading ? <LoadingRows /> : (
            <EmptyState message="유저 목록을 불러오지 못했습니다." action={<button type="button" onClick={refresh} className={BUTTON.primary}>다시 시도</button>} />
          )}
        </div>
      ) : (
        <>
          <div role="group" aria-label="레벨 구간" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3 max-sm:[&>:first-child]:col-span-2">
            <StatFilter label="전체 유저" value={users.length} hint={`평균 Lv.${average}`} Icon={Users} tone="text-amber-400" active={filter === MIN_LEVEL} onClick={() => changeFilter(MIN_LEVEL)} />
            <StatFilter label="상품권 미지급" value={count('unpaid')} hint="달성했지만 표시 없음" Icon={Gift} tone="text-rose-400" active={filter === 'unpaid'} onClick={() => changeFilter('unpaid')} />
            {VOUCHER_LEVELS.map((lv) => (
              <StatFilter key={lv} label={`Lv.${lv} 이상`} value={count(lv)} hint={`상품권 지급 ${users.filter((u) => u.vouchers[lv]).length}명`} Icon={Star} tone="text-emerald-400" active={filter === lv} onClick={() => changeFilter(lv)} />
            ))}
            <StatFilter label={`Lv.${MAX_LEVEL} 달성`} value={count(MAX_LEVEL)} hint="디스코드 역할 직접 지급" Icon={Crown} tone="text-yellow-300" active={filter === MAX_LEVEL} onClick={() => changeFilter(MAX_LEVEL)} />
          </div>

          <section aria-label="게임 유저 목록" className={`${PANEL} overflow-hidden`}>
            <div className="p-3 sm:p-4 flex flex-col sm:flex-row gap-2.5 border-b border-white/[0.08]">
              <SearchField value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="닉네임 검색" />
              <select aria-label="정렬" value={sort} onChange={(e) => { setSort(e.target.value as SortKey); setPage(1); }} className={`${FIELD} sm:w-44`}>
                {(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}
              </select>
            </div>

            {rows.length === 0 ? (
              <EmptyState
                message={users.length === 0 ? '아직 게임을 시작한 유저가 없습니다.' : '조건에 맞는 유저가 없습니다.'}
                action={users.length > 0 && <button type="button" className={BUTTON.neutral} onClick={() => { setQuery(''); changeFilter(MIN_LEVEL); }}>필터 지우기</button>}
              />
            ) : (
              <>
                <div aria-hidden className={`hidden ${ROW_GRID} px-5 py-2.5 text-xs text-stone-400 border-b border-white/[0.08]`}>
                  <span>닉네임</span><span>레벨·경험치</span><span>행동력</span><span />
                </div>
                <ul className="divide-y divide-white/[0.06]">
                  {rows.map((u) => {
                    const isMax = u.level >= MAX_LEVEL;
                    const maxExp = getMaxExp(u.level);
                    const maxAp = maxApFor(u.level);
                    return (
                      <li key={u.id} className={`${ROW_GRID} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 sm:px-5 py-3.5`}>
                        <div className="min-w-0">
                          <p className="truncate text-base text-stone-50">{displayName(u)}</p>
                          {unpaidVouchers(u).length > 0 && (
                            <p className="mt-0.5 text-xs text-rose-300">Lv.{unpaidVouchers(u).join('·')} 상품권 미지급</p>
                          )}
                          {isMax && (
                            <p className="mt-0.5 text-xs text-yellow-300">
                              👑 {u.masterAt ? `${new Date(u.masterAt).toLocaleDateString('ko-KR')} 달성` : `Lv.${MAX_LEVEL} 달성`}
                            </p>
                          )}
                        </div>
                        <div className="max-md:order-3 max-md:col-span-2 max-md:grid max-md:grid-cols-2 max-md:gap-5 md:contents">
                          <div className="min-w-0">
                            <p className="mb-1.5 flex items-baseline justify-between gap-2 text-sm tabular-nums">
                              <span className="text-amber-300">Lv.{u.level}</span>
                              <span className="text-xs text-stone-400">{isMax ? '최고 레벨' : `${u.exp}/${maxExp} EXP`}</span>
                            </p>
                            <MeterBar value={isMax ? 1 : u.exp} max={isMax ? 1 : maxExp} />
                          </div>
                          <div>
                            <p className="mb-1.5 flex items-baseline justify-between gap-2 text-sm tabular-nums">
                              <span className="md:hidden text-xs text-stone-400">행동력</span>
                              <span className="text-stone-200">{u.ap}<span className="text-xs text-stone-400">/{maxAp}</span></span>
                            </p>
                            <MeterBar value={u.ap} max={maxAp} />
                          </div>
                        </div>
                        <button type="button" onClick={() => setSelectedId(u.id)} aria-label={`${displayName(u)} 관리`} className={`${BUTTON.neutral} md:justify-self-end px-3!`}>
                          <Settings2 className="w-4 h-4" aria-hidden /> 관리
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            <Pager page={safePage} totalPages={totalPages} total={visible.length} pageSize={PAGE_SIZE} onChange={setPage} />
          </section>
        </>
      )}

      {selected && (
        <GameUserDialog
          key={selected.id}
          user={selected}
          onClose={() => setSelectedId(null)}
          onPatch={applyPatch}
          onDeleted={(id) => {
            setSelectedId(null);
            setUsers((prev) => prev?.filter((u) => u.id !== id) ?? prev);
          }}
        />
      )}
    </AdminShell>
  );
}
