// app/admin/components/AdminMemberTable.tsx
'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { AlertTriangle, Award, Download, Minus, Moon, Plus, UserX, Users } from 'lucide-react';
import { toast } from 'sonner';
import type { ActionResult } from '@/app/lib/adminAction';
import type { GuildMember, MemberPatch } from '../types';
import { getDaysSinceJoined, getPromotionStatus, isBreakOverdue, RANK_META, RANKS, toKstDate, todayKST } from '../utils';
import { useConfirm } from './AdminDialog';
import MemberDetailModal from './MemberDetailModal';
import { BUTTON, EmptyState, FIELD, PANEL, Pager, SearchField, StatFilter } from './ui';

interface Props {
  members: GuildMember[];
  onPromote: (id: string) => Promise<ActionResult<GuildMember>>;
  onWarningChange: (id: string, delta: number) => Promise<ActionResult<GuildMember>>;
  onUpdateMember: (id: string, patch: MemberPatch) => Promise<ActionResult<GuildMember>>;
  onDeleteMember: (id: string) => Promise<ActionResult<string>>;
}

const PAGE_SIZE = 10;
const WARNING_LIMIT = 3;

type Filter = 'all' | 'promotions' | 'warnings' | 'breaks' | 'blacklists';

const FILTERS: Record<Filter, (m: GuildMember) => boolean> = {
  all: (m) => !m.is_blacklisted,
  promotions: (m) => getPromotionStatus(m)?.eligible === true,
  warnings: (m) => !m.is_blacklisted && m.warning_count >= 2,
  breaks: (m) => !m.is_blacklisted && m.is_on_break,
  blacklists: (m) => m.is_blacklisted === true,
};

const SORTS = {
  joinDesc: { label: '최근 가입순', compare: (a: GuildMember, b: GuildMember) => toKstDate(b.joined_at).localeCompare(toKstDate(a.joined_at)) },
  joinAsc: { label: '오래된 가입순', compare: (a: GuildMember, b: GuildMember) => toKstDate(a.joined_at).localeCompare(toKstDate(b.joined_at)) },
  rankDesc: { label: '높은 등급순', compare: (a: GuildMember, b: GuildMember) => RANK_META[b.rank].weight - RANK_META[a.rank].weight },
  rankAsc: { label: '낮은 등급순', compare: (a: GuildMember, b: GuildMember) => RANK_META[a.rank].weight - RANK_META[b.rank].weight },
  nameAsc: { label: '이름순', compare: (a: GuildMember, b: GuildMember) => a.nickname.localeCompare(b.nickname, 'ko') },
} as const;
type SortKey = keyof typeof SORTS;

/** CSV 셀 이스케이프: 수식 실행(=, +, -, @) 방지 + 따옴표 처리 */
const csvCell = (value: string): string => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

function promotionText(m: GuildMember): string {
  if (m.is_blacklisted) return '제명';
  const promo = getPromotionStatus(m);
  if (!promo) return '자동 등업 없음';
  return promo.eligible ? '조건 충족' : `${promo.daysLeft}일 남음`;
}

function exportCsv(members: GuildMember[]) {
  const headers = ['닉네임', '현재 등급', '가입일', '활동 기간', '등업 상태', '경고 횟수', '휴식 여부', '복귀 예정일', '관리 메모', '블랙리스트 여부', '제명 사유'];
  const rows = members.map((m) =>
    [
      m.nickname, m.rank, toKstDate(m.joined_at), `${getDaysSinceJoined(m.joined_at)}일 차`, promotionText(m), String(m.warning_count),
      m.is_on_break ? '휴식 중' : '활동 중', m.break_end_date || '-', m.memo || '', m.is_blacklisted ? 'Y' : 'N', m.blacklist_reason || '',
    ].map(csvCell).join(','),
  );
  const blob = new Blob(['\uFEFF' + [headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `밤콩길드_명단백업_${todayKST()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  toast.success(`길드원 ${members.length}명의 명단을 내려받았습니다.`);
}

/** xl 이상은 표처럼 한 줄, 그 아래는 카드로 접힘 (가로 스크롤 없음) */
const ROW_GRID = 'xl:grid xl:grid-cols-[minmax(0,1.3fr)_148px_130px_120px_156px_minmax(0,1.2fr)_120px] xl:items-center xl:gap-4';

export default function AdminMemberTable({ members, onPromote, onWarningChange, onUpdateMember, onDeleteMember }: Props) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [filter, setFilter] = useState<Filter>('all');
  const [rankFilter, setRankFilter] = useState<GuildMember['rank'] | ''>('');
  const [sort, setSort] = useState<SortKey>('joinDesc');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  const counts = useMemo(() => {
    const month = todayKST().slice(0, 7);
    const active = members.filter(FILTERS.all);
    return {
      all: active.length,
      promotions: members.filter(FILTERS.promotions).length,
      warnings: members.filter(FILTERS.warnings).length,
      breaks: members.filter(FILTERS.breaks).length,
      blacklists: members.filter(FILTERS.blacklists).length,
      newThisMonth: active.filter((m) => toKstDate(m.joined_at).startsWith(month)).length,
      overdue: active.filter(isBreakOverdue).length,
    };
  }, [members]);

  const visible = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return members
      .filter((m) => FILTERS[filter](m) && (!rankFilter || m.rank === rankFilter) && (!q || m.nickname.toLowerCase().includes(q)))
      .sort(SORTS[sort].compare);
  }, [members, deferredQuery, filter, rankFilter, sort]);

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages); // 승급·삭제로 마지막 페이지가 비어도 빈 화면이 나오지 않게
  const rows = visible.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const selected = members.find((m) => m.id === selectedId);

  const changeFilter = (next: Filter) => {
    setFilter(next);
    setPage(1);
  };

  const run = async (id: string, action: () => Promise<ActionResult<GuildMember>>, message?: (m: GuildMember) => string) => {
    setBusyId(id);
    const result = await action();
    setBusyId(null);
    if (!result.ok) toast.error(result.message);
    else if (message) toast.success(message(result.data));
  };

  const handlePromote = async (m: GuildMember, nextRank: string) => {
    const ok = await confirm({
      title: `${m.nickname}님을 ${nextRank}(으)로 올릴까요?`,
      message: '디스코드 역할도 함께 바뀝니다.',
      confirmLabel: '승급',
    });
    if (ok) await run(m.id, () => onPromote(m.id), (r) => `${r.nickname}님이 ${r.rank} 등급이 되었습니다.`);
  };

  const handleRankChange = async (m: GuildMember, rank: GuildMember['rank']) => {
    const ok = await confirm({
      title: `${m.nickname}님의 등급을 바꿀까요?`,
      message: `${m.rank} → ${rank}\n디스코드 역할도 함께 바뀌고, 등업 대기일은 오늘부터 다시 계산됩니다.`,
      confirmLabel: '등급 변경',
    });
    if (ok) await run(m.id, () => onUpdateMember(m.id, { rank, last_promoted_at: todayKST() }), (r) => `${r.nickname}님의 등급을 ${r.rank}(으)로 바꿨습니다.`);
  };

  const isFiltered = query !== '' || rankFilter !== '' || filter !== 'all';

  return (
    <>
      <div role="group" aria-label="길드원 분류" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3 max-sm:[&>:first-child]:col-span-2">
        <StatFilter label="전체 길드원" value={counts.all} hint={`이번 달 신규 ${counts.newThisMonth}명`} Icon={Users} tone="text-amber-400" active={filter === 'all'} onClick={() => changeFilter('all')} />
        <StatFilter label="등업 대상" value={counts.promotions} hint="대기일을 채운 길드원" Icon={Award} tone="text-sky-400" active={filter === 'promotions'} onClick={() => changeFilter('promotions')} />
        <StatFilter label="경고 2회 이상" value={counts.warnings} hint={`${WARNING_LIMIT}회가 기준`} Icon={AlertTriangle} tone="text-rose-400" active={filter === 'warnings'} onClick={() => changeFilter('warnings')} />
        <StatFilter label="휴식 중" value={counts.breaks} hint={counts.overdue ? `복귀일 지남 ${counts.overdue}명` : '복귀일 지난 사람 없음'} Icon={Moon} tone="text-violet-400" active={filter === 'breaks'} onClick={() => changeFilter('breaks')} />
        <StatFilter label="블랙리스트" value={counts.blacklists} hint="전체 인원에서 제외" Icon={UserX} tone="text-stone-400" active={filter === 'blacklists'} onClick={() => changeFilter('blacklists')} />
      </div>

      <section aria-label="길드원 목록" className={`${PANEL} overflow-hidden`}>
        <div className="p-3 sm:p-4 flex flex-col lg:flex-row gap-2.5 border-b border-white/[0.08]">
          <SearchField value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="닉네임 검색" />
          <div className="flex gap-2.5">
            <select aria-label="등급" value={rankFilter} onChange={(e) => { setRankFilter(e.target.value as GuildMember['rank'] | ''); setPage(1); }} className={`${FIELD} lg:w-36`}>
              <option value="">모든 등급</option>
              {RANKS.map((r) => <option key={r} value={r}>{RANK_META[r].emoji} {r}</option>)}
            </select>
            <select aria-label="정렬" value={sort} onChange={(e) => { setSort(e.target.value as SortKey); setPage(1); }} className={`${FIELD} lg:w-36`}>
              {(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}
            </select>
            <button type="button" onClick={() => exportCsv(members)} disabled={members.length === 0} aria-label="명단 CSV로 내려받기" className={`${BUTTON.neutral} shrink-0 max-sm:px-3`}>
              <Download className="w-4 h-4" aria-hidden /> <span className="hidden sm:inline">CSV</span>
            </button>
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            message={isFiltered ? '조건에 맞는 길드원이 없습니다.' : '등록된 길드원이 없습니다.'}
            action={isFiltered && (
              <button type="button" className={BUTTON.neutral} onClick={() => { setQuery(''); setRankFilter(''); changeFilter('all'); }}>필터 지우기</button>
            )}
          />
        ) : (
          <>
            <div aria-hidden className={`hidden ${ROW_GRID} px-5 py-2.5 text-xs text-stone-400 border-b border-white/[0.08]`}>
              <span>닉네임</span><span>등급</span><span>가입</span><span>다음 등업</span><span>경고</span><span>상태·메모</span><span />
            </div>
            <ul className="divide-y divide-white/[0.06]">
              {rows.map((m) => {
                const promo = getPromotionStatus(m);
                const busy = busyId === m.id;
                return (
                  <li key={m.id} className={`${ROW_GRID} flex flex-wrap items-center gap-x-4 gap-y-3 px-4 sm:px-5 py-3.5 transition-opacity ${busy ? 'opacity-50' : ''}`}>
                    <div className="min-w-0 max-xl:flex-1 max-xl:basis-1/2">
                      <button
                        type="button"
                        onClick={() => setSelectedId(m.id)}
                        className="max-w-full inline-flex items-center gap-2 py-1.5 text-base text-stone-50 hover:text-amber-300 transition-colors"
                      >
                        <span className="truncate underline decoration-white/25 underline-offset-4">{m.nickname}</span>
                        <span className="sr-only">상세 정보 열기</span>
                      </button>
                      {!m.discord_id && <span className="block text-xs text-stone-400">디스코드 미연결</span>}
                    </div>

                    <select
                      aria-label={`${m.nickname} 등급`}
                      value={m.rank}
                      disabled={busy}
                      onChange={(e) => handleRankChange(m, e.target.value as GuildMember['rank'])}
                      className={`${FIELD} w-36! xl:w-full! ${RANK_META[m.rank].tone}`}
                    >
                      {RANKS.map((r) => <option key={r} value={r} className="text-stone-100">{RANK_META[r].emoji} {r}</option>)}
                    </select>

                    <div className="text-sm tabular-nums">
                      <span className="text-stone-200">{getDaysSinceJoined(m.joined_at)}일째</span>
                      <span className="max-xl:ml-1.5 xl:block text-xs text-stone-400">{toKstDate(m.joined_at)}</span>
                    </div>

                    <div className="text-sm">
                      {m.is_blacklisted ? <span className="text-rose-300">제명됨</span>
                        : !promo ? <span className="text-stone-400">자동 등업 없음</span>
                        : promo.eligible ? <span className="text-sky-300">조건 충족</span>
                        : <span className="text-stone-300 tabular-nums">{promo.daysLeft}일 남음</span>}
                    </div>

                    <div className="flex items-center gap-1.5" role="group" aria-label={`${m.nickname} 경고 ${m.warning_count}회`}>
                      <button type="button" aria-label="경고 1회 줄이기" disabled={busy || m.warning_count <= 0} onClick={() => run(m.id, () => onWarningChange(m.id, -1))} className="grid place-items-center w-10 h-10 rounded-lg text-stone-300 enabled:hover:bg-white/10 disabled:opacity-30 transition-colors">
                        <Minus className="w-4 h-4" aria-hidden />
                      </button>
                      <span className={`min-w-12 text-center text-sm tabular-nums ${m.warning_count >= WARNING_LIMIT ? 'text-rose-300' : m.warning_count === 2 ? 'text-amber-300' : m.warning_count ? 'text-stone-200' : 'text-stone-400'}`}>
                        경고 {m.warning_count}
                      </span>
                      <button type="button" aria-label="경고 1회 추가" disabled={busy} onClick={() => run(m.id, () => onWarningChange(m.id, 1), (r) => `${r.nickname}님 경고 ${r.warning_count}회`)} className="grid place-items-center w-10 h-10 rounded-lg text-stone-300 enabled:hover:bg-rose-500/20 enabled:hover:text-rose-300 disabled:opacity-30 transition-colors">
                        <Plus className="w-4 h-4" aria-hidden />
                      </button>
                    </div>

                    <div className="min-w-0 max-xl:basis-full text-[13px] text-stone-400 empty:hidden xl:empty:block">
                      {m.is_blacklisted && <p className="truncate text-rose-300">사유: {m.blacklist_reason || '미입력'}</p>}
                      {!m.is_blacklisted && m.is_on_break && (
                        <p className={isBreakOverdue(m) ? 'text-amber-300' : 'text-violet-300'}>
                          {isBreakOverdue(m) ? `복귀 예정일 지남 (${toKstDate(m.break_end_date)})` : m.break_end_date ? `휴식 중, ${toKstDate(m.break_end_date)} 복귀` : '휴식 중, 복귀일 미정'}
                        </p>
                      )}
                      {m.memo && <p className="truncate" title={m.memo}>{m.memo}</p>}
                    </div>

                    <div className="max-xl:ml-auto xl:text-right empty:hidden xl:empty:block">
                      {promo?.eligible && (
                        <button type="button" disabled={busy} onClick={() => handlePromote(m, promo.nextRank)} className={`${BUTTON.primary} px-3!`}>
                          {promo.nextRank} 승급
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <Pager page={safePage} totalPages={totalPages} total={visible.length} pageSize={PAGE_SIZE} onChange={setPage} />
      </section>

      {selected && (
        <MemberDetailModal key={selected.id} member={selected} onClose={() => setSelectedId(null)} onSave={onUpdateMember} onDelete={onDeleteMember} />
      )}
      {confirmDialog}
    </>
  );
}
