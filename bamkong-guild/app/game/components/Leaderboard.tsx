// app/game/components/Leaderboard.tsx
'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Trophy, Medal, RefreshCcw } from 'lucide-react';
import { getLeaderboard, type Ranker } from '../growthActions';

interface LeaderboardProps {
  /** 내 Discord ID (내 순위 강조용) */
  myId?: string;
}

/** 새로고침 연타로 Firestore 읽기가 늘지 않도록 최소 간격 */
const REFRESH_COOLDOWN_MS = 10_000;

const RANK_STYLE = [
  'bg-amber-100/80 border-amber-300 text-amber-900 shadow-md',
  'bg-stone-100/80 border-stone-300 text-stone-800 shadow-sm',
  'bg-orange-50/80 border-orange-200 text-orange-900 shadow-sm',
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
      className="w-full bg-white/90 backdrop-blur-md border border-amber-200/60 rounded-[2rem] p-5 sm:p-6 shadow-lg flex flex-col h-[440px] sm:h-[520px] lg:h-auto lg:flex-1 lg:min-h-[300px] lg:max-h-[600px]"
    >
      <div className="flex justify-between items-center mb-4 sm:mb-6 px-2">
        <h3 className="text-xl font-black text-stone-800 flex items-center gap-2">🏆 명예의 전당</h3>
        <div className="flex items-center gap-2">
          {myRank >= 0 && (
            <span className="text-xs font-black text-amber-700 bg-amber-100 px-2 py-1 rounded-full">내 순위 {myRank + 1}위</span>
          )}
          <button
            onClick={() => void fetchRanking()}
            disabled={isLoading}
            className="p-2 text-stone-400 hover:text-amber-600 hover:bg-amber-50 rounded-full transition-all disabled:opacity-50"
            title="새로고침"
            aria-label="랭킹 새로고침"
          >
            <RefreshCcw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="score-scroll flex-1 min-h-0 overflow-y-auto p-1 pr-2 flex flex-col gap-3">
        {isLoading && rankers.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-stone-400 font-bold animate-pulse">
            랭킹을 불러오는 중...
          </div>
        ) : hasError && rankers.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-stone-400 font-medium">
            랭킹을 불러오지 못했어요.
          </div>
        ) : rankers.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-stone-400 font-medium">
            아직 랭킹 데이터가 없습니다.
          </div>
        ) : (
          <ol className="flex flex-col gap-3">
            {rankers.map((ranker, idx) => {
              const isMe = ranker.id === myId;
              return (
                <li
                  key={ranker.id}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                    RANK_STYLE[idx] ?? 'bg-white border-stone-100 text-stone-600 hover:bg-stone-50'
                  } ${isMe ? 'ring-2 ring-amber-400 ring-offset-1' : ''}`}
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
