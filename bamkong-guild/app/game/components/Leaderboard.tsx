// app/game/components/Leaderboard.tsx
'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Trophy, Medal, RefreshCcw } from 'lucide-react';
import { getLeaderboard, type Ranker } from '../growthActions';
import { PANEL } from './GameShell';

interface LeaderboardProps {
  /** 내 Discord ID (내 순위 강조용) */
  myId?: string;
}

/** 새로고침 연타로 Firestore 읽기가 늘지 않도록 최소 간격 */
const REFRESH_COOLDOWN_MS = 10_000;

const RANK_STYLE = [
  'bg-gradient-to-r from-amber-100 to-amber-50 border-amber-300 text-amber-950',
  'bg-gradient-to-r from-stone-100 to-white border-stone-300 text-stone-800',
  'bg-gradient-to-r from-orange-100/80 to-orange-50/60 border-orange-200 text-orange-950',
];

function RankBadge({ index }: { index: number }) {
  if (index === 0) return <Trophy className="w-5 h-5 text-amber-500 fill-amber-200" aria-label="1위" />;
  if (index === 1) return <Medal className="w-5 h-5 text-stone-400 fill-stone-200" aria-label="2위" />;
  if (index === 2) return <Medal className="w-5 h-5 text-orange-400 fill-orange-200" aria-label="3위" />;
  return <span className="font-bold w-5 text-center">{index + 1}</span>;
}

export default function Leaderboard({ myId }: LeaderboardProps) {
  const [rankers, setRankers] = useState<Ranker[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const lastFetchRef = useRef(0);

  const fetchRanking = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastFetchRef.current < REFRESH_COOLDOWN_MS) return;
    lastFetchRef.current = now;

    setIsLoading(true);
    try {
      const result = await getLeaderboard();
      if (result.ok) {
        setRankers(result.data);
        setHasError(false);
      } else {
        setHasError(true);
      }
    } catch (error) {
      console.error('랭킹 불러오기 실패:', error);
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRanking(true);
  }, [fetchRanking]);

  const myRank = myId ? rankers.findIndex((r) => r.id === myId) : -1;

  return (
    <section
      aria-label="명예의 전당"
      className={`${PANEL} w-full p-4 sm:p-5 flex flex-col h-[420px] sm:h-[480px] lg:h-auto lg:flex-1 lg:min-h-[280px]`}
    >
      <div className="flex justify-between items-center mb-3 sm:mb-4 pb-3 border-b border-dashed border-[#e8d5b5]">
        <h2 className="text-lg sm:text-xl font-black text-[#3d2a17] flex items-center gap-2">
          <span className="grid place-items-center w-8 h-8 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 shadow-[0_2px_0_#b45309]">
            <Trophy className="w-4 h-4 text-white fill-white/40" aria-hidden />
          </span>
          명예의 전당
        </h2>
        <div className="flex items-center gap-2">
          {myRank >= 0 && (
            <span className="text-xs font-black text-amber-800 bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-full">내 순위 {myRank + 1}위</span>
          )}
          <button
            onClick={() => void fetchRanking()}
            disabled={isLoading}
            className="p-2 text-[#a8865c] hover:text-amber-700 hover:bg-amber-100/70 rounded-full transition-colors disabled:opacity-50"
            title="새로고침"
            aria-label="랭킹 새로고침"
          >
            <RefreshCcw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="score-scroll flex-1 min-h-0 overflow-y-auto p-1 pr-2 -mr-1 flex flex-col">
        {isLoading && rankers.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-[#a8865c] font-bold animate-pulse">
            랭킹을 불러오는 중...
          </div>
        ) : hasError && rankers.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-[#a8865c] font-medium">
            랭킹을 불러오지 못했어요.
          </div>
        ) : rankers.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-[#a8865c] font-medium">
            아직 랭킹 데이터가 없습니다.
          </div>
        ) : (
          <ol className="flex flex-col gap-2">
            {rankers.map((ranker, idx) => {
              const isMe = ranker.id === myId;
              return (
                <li
                  key={ranker.id}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl border transition-colors ${
                    RANK_STYLE[idx] ?? 'bg-white/70 border-[#efe2c9] text-[#5c3a16] hover:bg-white'
                  } ${isMe ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-[#fffaf1]' : ''}`}
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div className="flex items-center justify-center w-8 shrink-0">
                      <RankBadge index={idx} />
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      {ranker.image ? (
                        <img
                          src={ranker.image}
                          alt=""
                          width={24}
                          height={24}
                          loading="lazy"
                          className="w-6 h-6 rounded-full border border-stone-200 shrink-0"
                        />
                      ) : (
                        <span className="w-6 h-6 rounded-full bg-amber-100 flex items-center justify-center text-[11px] shrink-0">🌰</span>
                      )}
                      <span className="font-bold text-[15px] truncate">
                        {ranker.displayName}
                        {isMe && <span className="ml-1 text-xs text-amber-600">(나)</span>}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <span className="block font-black text-[15px]">Lv. {ranker.level}</span>
                    <span className="block text-[11px] font-bold opacity-60">{ranker.exp} EXP</span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
