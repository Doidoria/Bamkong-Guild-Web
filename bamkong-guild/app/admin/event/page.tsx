// app/admin/event/page.tsx
'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import { Check, RotateCcw, Save, Send, Shuffle, Trophy } from 'lucide-react';
import { events, mainEvent, type GuildEvent } from '@/app/events/data/eventData';
import { safeAction } from '../safeAction';
import { todayKST } from '../utils';
import AdminShell from '../components/AdminShell';
import { useConfirm } from '../components/AdminDialog';
import { BUTTON, EmptyState, FIELD, LoadingRows, PANEL, RefreshButton, SearchField } from '../components/ui';
import {
  loadScoreboard, resetScoreboard, saveRound, sendFinalResult, type EventParticipant,
} from './actions';
import {
  EMPTY_BOARD, ROUND_COUNT, computeStandings, scoreForRank, slotKeys,
  type RoundRanks, type ScoreboardData,
} from './scoring';

/** 슬롯 키("1", "3-2" …) → memberId → 입력 중인 문자열 */
type Drafts = Record<string, Record<string, string>>;
const ROUND_NUMBERS = Array.from({ length: ROUND_COUNT }, (_, i) => i + 1);
const ALL_SLOT_KEYS = ROUND_NUMBERS.flatMap(slotKeys);
const RESET_KEYWORD = '초기화';
const MEDALS = ['🥇', '🥈', '🥉'] as const;

/** 테스트용 임의값 버튼은 로컬(npm run dev)에서만 표시 */
const IS_DEV = process.env.NODE_ENV !== 'production';

function toDrafts(board: ScoreboardData): Drafts {
  return Object.fromEntries(
    ALL_SLOT_KEYS.map((key) => [
      key,
      Object.fromEntries(Object.entries(board.rounds[key] ?? {}).map(([id, rank]) => [id, String(rank)])),
    ]),
  );
}

function parseDraft(draft: Record<string, string> = {}): RoundRanks {
  const out: RoundRanks = {};
  for (const [id, value] of Object.entries(draft)) {
    const n = Number(value);
    if (value !== '' && Number.isInteger(n) && n > 0) out[id] = n;
  }
  return out;
}

function sameRanks(a: RoundRanks, b: RoundRanks = {}): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

/** 같은 순위를 여러 명이 가진 경우 (공동 순위 확인용) */
function findDuplicates(ranks: RoundRanks): Set<number> {
  const count = new Map<number, number>();
  Object.values(ranks).forEach((r) => count.set(r, (count.get(r) ?? 0) + 1));
  return new Set([...count].filter(([, c]) => c > 1).map(([r]) => r));
}

/** 테스트용: 모든 라운드·판에 임의 순위 입력 (약 10%는 불참) */
function randomDrafts(participants: EventParticipant[]): Drafts {
  return Object.fromEntries(
    ALL_SLOT_KEYS.map((key) => {
      const shuffled = [...participants].sort(() => Math.random() - 0.5);
      const present = shuffled.filter(() => Math.random() >= 0.1);
      return [key, Object.fromEntries(present.map((p, i) => [p.id, String(i + 1)]))];
    }),
  );
}

/** 이벤트를 고르면 key가 바뀌어 점수판이 처음부터 새로 만들어짐 (이전 이벤트의 입력이 섞이지 않음) */
export default function EventScorePage() {
  const [eventId, setEventId] = useState(mainEvent?.id);
  const event = events.find((e) => e.id === eventId);

  if (!event) {
    return (
      <AdminShell title="이벤트 점수판">
        <div className={PANEL}><EmptyState message="등록된 이벤트가 없습니다. eventData.ts에 이벤트를 추가하면 점수판이 만들어집니다." /></div>
      </AdminShell>
    );
  }
  return <Scoreboard key={event.id} event={event} onSelectEvent={setEventId} />;
}

function Scoreboard({ event, onSelectEvent }: { event: GuildEvent; onSelectEvent: (id: string) => void }) {
  const [participants, setParticipants] = useState<EventParticipant[]>([]);
  const [board, setBoard] = useState<ScoreboardData>(EMPTY_BOARD);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [round, setRound] = useState(1);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const { confirm, confirmDialog } = useConfirm();
  const eventId = event.id;

  const load = useCallback(async () => {
    const result = await safeAction(() => loadScoreboard(eventId));
    if (result.ok) {
      setParticipants(result.data.participants);
      setBoard(result.data.board);
      setDrafts(toDrafts(result.data.board));
      setStatus('ready');
    } else {
      toast.error(result.message);
      // 이미 화면이 있으면 입력 중이던 내용을 지키고, 첫 조회 실패일 때만 오류 화면
      setStatus((prev) => (prev === 'ready' ? prev : 'failed'));
    }
    setRefreshing(false);
  }, [eventId]);

  useEffect(() => {
    // 첫 조회: 상태 변경은 모두 응답이 온 뒤(await 이후)에 일어남
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const dirtyRounds = useMemo(
    () =>
      ROUND_NUMBERS.filter((r) =>
        slotKeys(r).some((key) => !sameRanks(parseDraft(drafts[key]), board.rounds[key])),
      ),
    [drafts, board.rounds],
  );

  // 저장 안 한 입력이 있으면 새로고침·탭 닫기 시 브라우저 경고
  useEffect(() => {
    if (dirtyRounds.length === 0) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirtyRounds.length]);

  const currentKeys = useMemo(() => slotKeys(round), [round]);
  const isMulti = currentKeys.length > 1;

  /** 현재 라운드의 판별 순위 (1·2R은 1개, 3R은 5개) */
  const currentRanks = useMemo(() => currentKeys.map((key) => parseDraft(drafts[key])), [currentKeys, drafts]);
  const duplicateRanks = useMemo(() => currentRanks.map(findDuplicates), [currentRanks]);

  const enteredCount = useMemo(
    () => participants.filter((p) => currentRanks.some((ranks) => ranks[p.id] !== undefined)).length,
    [participants, currentRanks],
  );

  const preview = useMemo(() => {
    const names = { ...board.names, ...Object.fromEntries(participants.map((p) => [p.id, p.nickname])) };
    const rounds = Object.fromEntries(ALL_SLOT_KEYS.map((key) => [key, parseDraft(drafts[key])]));
    return computeStandings({ names, rounds }, ROUND_COUNT);
  }, [board.names, participants, drafts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? participants.filter((p) => p.nickname.toLowerCase().includes(q)) : participants;
  }, [participants, query]);

  const setRank = (slotKey: string, memberId: string, value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 3);
    setDrafts((prev) => ({ ...prev, [slotKey]: { ...prev[slotKey], [memberId]: digits } }));
  };

  /** Enter → 같은 판의 다음 사람, Shift+Enter → 이전 사람 */
  const handleRankKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const col = e.currentTarget.dataset.col;
    const inputs = Array.from(
      listRef.current?.querySelectorAll<HTMLInputElement>(`input[data-rank-input][data-col="${col}"]`) ?? [],
    );
    const index = inputs.indexOf(e.currentTarget);
    const next = inputs[index + (e.shiftKey ? -1 : 1)];
    next?.focus();
    next?.select();
  };

  const handleRefresh = async () => {
    if (
      dirtyRounds.length &&
      !(await confirm({ title: '저장하지 않은 입력이 사라져요', message: `${dirtyRounds.join(', ')}라운드 입력을 버리고 저장된 값으로 다시 불러옵니다.`, confirmLabel: '버리고 새로고침', danger: true }))
    ) return;
    setRefreshing(true);
    await load();
  };

  const handleSelectEvent = async (id: string) => {
    if (id === event.id) return;
    if (
      dirtyRounds.length &&
      !(await confirm({ title: '저장하지 않은 입력이 사라져요', message: `${dirtyRounds.join(', ')}라운드 입력을 버리고 다른 이벤트를 엽니다.`, confirmLabel: '버리고 이동', danger: true }))
    ) return;
    onSelectEvent(id);
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: '점수판을 초기화할까요?',
      message: '모든 라운드 점수와 전송 기록이 삭제되고 되돌릴 수 없습니다. 이미 디스코드에 보낸 메시지는 남습니다.',
      confirmLabel: '점수판 초기화',
      danger: true,
      keyword: RESET_KEYWORD,
    });
    if (!ok) return;
    setBusy(true);
    const result = await safeAction(() => resetScoreboard(event.id));
    setBusy(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setBoard(result.data);
    setDrafts(toDrafts(result.data));
    setRound(1);
    toast.success('점수판을 초기화했습니다.');
  };

  const handleFillRandom = async () => {
    if (participants.length === 0) {
      toast.error('참가 대상이 없습니다.');
      return;
    }
    if (!(await confirm({ title: '임의 순위로 채울까요?', message: '모든 라운드의 입력칸을 덮어씁니다. 저장하기 전에는 DB에 반영되지 않습니다.', confirmLabel: '채우기' }))) return;
    setDrafts(randomDrafts(participants));
    toast.success('임의 순위를 채웠습니다. 라운드별로 저장해야 반영돼요.');
  };

  const handleSave = async (send: boolean) => {
    if (send) {
      const resend = board.sentRounds.includes(round);
      const ok = await confirm({
        title: resend ? `${round}라운드 결과를 다시 보낼까요?` : `${round}라운드 결과를 보낼까요?`,
        message: `입력한 ${enteredCount}명의 순위를 저장하고 디스코드 이벤트 채널에 올립니다.${resend ? '\n이미 보낸 메시지는 그대로 남고 새 메시지가 하나 더 올라갑니다.' : ''}`,
        confirmLabel: '저장하고 보내기',
      });
      if (!ok) return;
    }
    setBusy(true);
    const result = await safeAction(() => saveRound(event.id, round, currentRanks, send));
    setBusy(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setBoard(result.data);
    toast.success(send ? `${round}라운드 결과를 디스코드에 보냈습니다.` : `${round}라운드를 저장했습니다.`);
  };

  const handleFinal = async () => {
    const ok = await confirm({
      title: board.finalSentAt ? '최종 결과를 다시 보낼까요?' : '최종 결과를 보낼까요?',
      message: `합산 순위와 보상·벌칙 대상을 디스코드 이벤트 채널에 올립니다.${board.finalSentAt ? '\n이미 보낸 메시지는 그대로 남습니다.' : ''}`,
      confirmLabel: '최종 결과 보내기',
    });
    if (!ok) return;
    setBusy(true);
    const result = await safeAction(() => sendFinalResult(event.id));
    setBusy(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setBoard(result.data);
    toast.success('최종 결과를 디스코드에 보냈습니다.');
  };

  /** 최근 이벤트부터. 이벤트가 하나뿐이어도 어떤 이벤트를 보고 있는지 알 수 있게 항상 표시 */
  const eventPicker = (
    <select aria-label="이벤트 선택" value={event.id} disabled={busy} onChange={(e) => handleSelectEvent(e.target.value)} className={`${FIELD} w-auto! max-w-full`}>
      {[...events].sort((a, b) => b.startDate.localeCompare(a.startDate)).map((e) => (
        <option key={e.id} value={e.id}>{e.startDate} {e.title}</option>
      ))}
    </select>
  );

  if (status !== 'ready') {
    return (
      <AdminShell title={`${event.title} 점수판`} actions={eventPicker}>
        <div className={PANEL}>
          {status === 'loading' ? <LoadingRows rows={8} /> : (
            <EmptyState
              message="점수판을 불러오지 못했습니다."
              action={<button type="button" className={BUTTON.primary} onClick={() => { setStatus('loading'); void load(); }}>다시 시도</button>}
            />
          )}
        </div>
      </AdminShell>
    );
  }

  const roundInfo = event.rounds[round - 1];
  const isEnded = event.endDate < todayKST();
  const emptyRounds = ROUND_NUMBERS.filter((r) => !slotKeys(r).some((key) => Object.keys(board.rounds[key] ?? {}).length > 0));
  const isDirty = dirtyRounds.includes(round);

  /** 최종 전송을 막는 이유 (버튼을 누른 뒤 오류로 알리지 않고 미리 보여줌) */
  const finalBlocker = dirtyRounds.length
    ? `${dirtyRounds.join(', ')}라운드를 먼저 저장해 주세요.`
    : emptyRounds.length
      ? `${emptyRounds.join(', ')}라운드 순위가 아직 없어요.`
      : null;

  return (
    <AdminShell
      fitScreen
      title={`${event.title} 점수판`}
      description={isEnded ? `${event.endDate}에 끝난 이벤트입니다.` : `${event.startDate} 진행 · 참가 대상 ${participants.length}명`}
      leaveWarning={dirtyRounds.length ? `${dirtyRounds.join(', ')}라운드에 저장하지 않은 순위가 있습니다.` : null}
      actions={
        <>
          {eventPicker}
          {IS_DEV && (
            <button type="button" onClick={handleFillRandom} disabled={busy || refreshing} className={BUTTON.neutral}>
              <Shuffle className="w-4 h-4" aria-hidden /> 임의값
            </button>
          )}
          <RefreshButton busy={refreshing} disabled={busy} onClick={handleRefresh} />
          <button type="button" onClick={handleReset} disabled={busy || refreshing} className={BUTTON.danger}>
            <RotateCcw className="w-4 h-4" aria-hidden /> 초기화
          </button>
        </>
      }
    >
      <div className="grid gap-5 lg:gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[minmax(0,1fr)] flex-1 min-h-0">
        {/* 라운드 입력 */}
        <section aria-label="순위 입력" className={`${PANEL} flex flex-col min-w-0 min-h-0 lg:overflow-hidden`}>
          <div role="tablist" aria-label="라운드" className="shrink-0 grid grid-cols-3 border-b border-white/[0.08]">
            {ROUND_NUMBERS.map((r) => {
              const sent = board.sentRounds.includes(r);
              const state = dirtyRounds.includes(r) ? '저장 안 됨' : sent ? '전송함' : emptyRounds.includes(r) ? '입력 전' : '저장됨';
              return (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={round === r}
                  onClick={() => setRound(r)}
                  className={`py-2.5 text-center border-b-2 transition-colors ${round === r ? 'border-amber-500 text-amber-300' : 'border-transparent text-stone-300 hover:text-stone-50'}`}
                >
                  <span className="block text-sm sm:text-base">{r}라운드</span>
                  <span className={`mt-0.5 inline-flex items-center gap-1 text-xs ${state === '저장 안 됨' ? 'text-amber-300' : state === '전송함' ? 'text-emerald-300' : 'text-stone-400'}`}>
                    {state === '전송함' && <Check className="w-3 h-3" aria-hidden />}
                    {state}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="shrink-0 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0">
              <h2 className="text-base text-stone-50 break-keep">{roundInfo?.title}</h2>
              <p className="mt-0.5 text-xs text-stone-400 break-keep">
                {enteredCount}/{participants.length}명 입력{isMulti && ` · ${currentKeys.length}판 점수 합산`} · 빈칸은 불참(0점)
              </p>
            </div>
            <div className="flex sm:w-56"><SearchField value={query} onChange={setQuery} placeholder="닉네임 검색" /></div>
          </div>

          <ul
            ref={listRef}
            className={`score-scroll flex-1 min-h-0 lg:overflow-y-auto border-t border-white/[0.08] p-2 sm:p-3 grid gap-x-3 content-start ${isMulti ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}
          >
            {/* 여러 판: 판 번호 머리글 (휴대폰에서는 입력칸 안의 안내로 대신함) */}
            {isMulti && filtered.length > 0 && (
              <li aria-hidden className="hidden sm:flex items-center gap-2 px-2 pb-1 text-xs text-stone-400">
                <span className="flex-1">닉네임</span>
                {currentKeys.map((key, i) => <span key={key} className="w-13 text-center">{i + 1}판</span>)}
                <span className="w-12 text-right">합계</span>
              </li>
            )}

            {filtered.map((p) => {
              const ranks = currentRanks.map((r) => r[p.id]);
              const entered = ranks.some((r) => r !== undefined);
              const total = ranks.reduce<number>((sum, r) => sum + (r !== undefined ? scoreForRank(r) : 0), 0);
              const isShared = !isMulti && ranks[0] !== undefined && duplicateRanks[0].has(ranks[0]);
              return (
                <li key={p.id} className={`flex items-center gap-2 px-2 py-1.5 border-b border-white/[0.06] ${isMulti ? 'max-sm:flex-wrap' : ''}`}>
                  <span className={`flex-1 min-w-0 truncate text-[15px] ${isMulti ? 'max-sm:basis-2/3' : ''} ${entered ? 'text-stone-50' : 'text-stone-400'}`}>
                    {p.nickname}
                    {isShared && <span className="ml-1.5 text-xs text-sky-300">공동</span>}
                  </span>
                  <span className={`shrink-0 w-12 text-right text-sm text-amber-300 tabular-nums ${isMulti ? 'sm:order-last' : ''}`}>{entered ? `+${total}` : ''}</span>
                  <span className={`flex gap-2 ${isMulti ? 'max-sm:basis-full' : ''}`}>
                    {currentKeys.map((key, i) => {
                      const rank = ranks[i];
                      const dup = rank !== undefined && duplicateRanks[i].has(rank);
                      return (
                        <input
                          key={key}
                          data-rank-input
                          data-col={i}
                          inputMode="numeric"
                          enterKeyHint="next"
                          autoComplete="off"
                          aria-label={isMulti ? `${p.nickname} ${i + 1}판 순위` : `${p.nickname} 순위`}
                          title={rank !== undefined ? `+${scoreForRank(rank)}점${dup ? ' (공동)' : ''}` : '불참'}
                          value={drafts[key]?.[p.id] ?? ''}
                          onChange={(e) => setRank(key, p.id, e.target.value)}
                          onKeyDown={handleRankKeyDown}
                          onFocus={(e) => e.currentTarget.select()}
                          placeholder={isMulti ? `${i + 1}판` : '순위'}
                          className={`h-10 px-1 rounded-lg bg-[#0f0d0b] border text-center text-base sm:text-sm text-stone-50 placeholder-stone-500 tabular-nums focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/25 ${
                            isMulti ? 'w-13 max-sm:flex-1 max-sm:min-w-0' : 'w-16'
                          } ${dup ? 'border-sky-400/70' : 'border-white/15'}`}
                        />
                      );
                    })}
                  </span>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="col-span-full"><EmptyState message={query ? '검색한 닉네임이 참가 대상에 없습니다.' : '참가 대상이 없습니다.'} /></li>
            )}
          </ul>

          <div className="shrink-0 max-lg:sticky max-lg:bottom-0 z-10 flex gap-2.5 p-3 sm:p-4 bg-[#1a1613] border-t border-white/[0.08] rounded-b-2xl">
            <button type="button" onClick={() => handleSave(false)} disabled={busy || !isDirty} className={`${BUTTON.neutral} flex-1`}>
              <Save className="w-4 h-4" aria-hidden /> {isDirty ? '저장' : '저장됨'}
            </button>
            <button type="button" onClick={() => handleSave(true)} disabled={busy || enteredCount === 0} className={`${BUTTON.primary} flex-[1.6]`}>
              <Send className="w-4 h-4" aria-hidden /> {round}라운드 결과 보내기
            </button>
          </div>
        </section>

        {/* 합산 미리보기 */}
        <section aria-label="합산 순위" className={`${PANEL} flex flex-col min-w-0 min-h-0 overflow-hidden`}>
          <div className="shrink-0 px-4 pt-4 pb-3">
            <h2 className="text-base text-stone-50">합산 순위 미리보기</h2>
            <p className="mt-0.5 text-xs text-stone-400">저장 전 입력도 바로 반영돼요 · 괄호는 라운드별 점수</p>
          </div>
          <ol className="score-scroll flex-1 min-h-0 max-lg:max-h-[60vh] overflow-y-auto border-t border-white/[0.08] px-2">
            {preview.map((s) => (
              <li key={s.memberId} className="flex items-center gap-2 px-2 py-2 border-b border-white/[0.06] text-sm tabular-nums">
                <span className={`w-7 text-center ${s.place <= 3 ? 'text-lg leading-none' : 'text-stone-400'}`}>
                  {MEDALS[s.place - 1] ?? s.place}
                </span>
                <span className="flex-1 min-w-0 truncate text-stone-100">{s.nickname}</span>
                <span className="text-xs text-stone-400">({s.roundScores.map((v) => v ?? '-').join(' / ')})</span>
                <span className="w-8 text-right text-base text-amber-300">{s.total}</span>
              </li>
            ))}
            {preview.length === 0 && <li><EmptyState message="순위를 입력하면 여기에 합산 순위가 나타납니다." /></li>}
          </ol>
          <div className="shrink-0 p-3 sm:p-4 border-t border-white/[0.08]">
            {finalBlocker && <p className="mb-2.5 text-center text-xs text-stone-400 break-keep">{finalBlocker}</p>}
            <button type="button" onClick={handleFinal} disabled={busy || finalBlocker !== null} className={`${BUTTON.primary} w-full`}>
              <Trophy className="w-4 h-4" aria-hidden />
              {board.finalSentAt ? '최종 결과 다시 보내기' : '최종 결과 보내기'}
            </button>
          </div>
        </section>
      </div>
      {confirmDialog}
    </AdminShell>
  );
}
