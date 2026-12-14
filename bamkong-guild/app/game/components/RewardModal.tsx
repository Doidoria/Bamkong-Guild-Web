// app/game/components/RewardModal.tsx
'use client';
import { motion } from 'framer-motion';
import { Gift, Check, Lock, Crown } from 'lucide-react';
import GameModal from './GameModal';
import { EVOLUTION_LEVEL, MAX_LEVEL } from '../growthConfig';

interface RewardModalProps {
  isOpen: boolean;
  onClose: () => void;
  level: number;
}

interface Milestone {
  level: number;
  title: string;
  desc: string;
  /** 이전 단계 달성 전에는 내용을 숨김 */
  hiddenUntil?: number;
  Icon: typeof Gift;
  tone: { done: string; icon: string; text: string };
}

const MILESTONES: readonly Milestone[] = [
  {
    level: EVOLUTION_LEVEL,
    title: '5,000원 상품권',
    desc: '상품권 코드를 보내드려요!',
    Icon: Gift,
    tone: { done: 'from-amber-50 to-orange-50 border-amber-300', icon: 'from-amber-300 to-orange-500 shadow-[0_3px_0_#b45309]', text: 'text-amber-700' },
  },
  {
    level: MAX_LEVEL,
    title: '5,000원 상품권 + 밤콩마스터 칭호',
    desc: '만렙 달성의 영광스러운 증표!',
    hiddenUntil: EVOLUTION_LEVEL,
    Icon: Crown,
    tone: { done: 'from-violet-50 to-fuchsia-50 border-violet-300', icon: 'from-violet-400 to-fuchsia-500 shadow-[0_3px_0_#7e22ce]', text: 'text-violet-700' },
  },
];

export default function RewardModal({ isOpen, onClose, level }: RewardModalProps) {
  const next = MILESTONES.find((m) => level < m.level);
  const prevLevel = next ? (MILESTONES[MILESTONES.indexOf(next) - 1]?.level ?? 0) : MAX_LEVEL;
  const progress = next ? Math.min(100, ((level - prevLevel) / (next.level - prevLevel)) * 100) : 100;

  return (
    <GameModal
      isOpen={isOpen}
      onClose={onClose}
      title="레벨 달성 보상"
      Icon={Gift}
      footer={<p className="text-[11px] sm:text-xs font-bold text-[#a8865c] text-center break-keep">※ 보상 내용은 길드 상황에 따라 변경될 수 있습니다.</p>}
    >
      <div className="px-5 sm:px-6 py-5 flex flex-col gap-4">
        <p className="text-center text-xs sm:text-sm font-bold text-[#8a6a45] break-keep">
          밤콩이를 정성껏 키워주시는 런너님을 위해<br />레벨 구간마다 특별한 선물이 기다리고 있어요! 🌰
        </p>

        {/* 다음 목표까지 진행도 */}
        <div className="rounded-2xl bg-[#fbf1de] border border-[#efdfc2] px-4 py-3">
          <div className="flex items-center justify-between text-xs sm:text-sm font-black mb-2">
            <span>현재 Lv.{level}</span>
            <span className="text-amber-700">{next ? `다음 보상 Lv.${next.level}` : '모든 보상 달성!'}</span>
          </div>
          <div
            role="progressbar"
            aria-label="다음 보상까지 진행도"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            className="h-3 rounded-full bg-[#efe0c4] shadow-[inset_0_2px_3px_rgba(92,58,22,0.18)] overflow-hidden"
          >
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ type: 'spring', stiffness: 90, damping: 20, delay: 0.15 }}
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
            />
          </div>
          {next && (
            <p className="mt-1.5 text-[11px] font-bold text-[#a8865c] text-right tabular-nums">
              {next.level - level}레벨 남았어요
            </p>
          )}
        </div>

        {/* 보상 목록 (타임라인) */}
        <ol className="relative flex flex-col gap-3 pl-1">
          <span aria-hidden className="absolute left-[1.6rem] top-6 bottom-6 w-[3px] rounded-full bg-[#efe0c4]" />
          {MILESTONES.map((m, i) => {
            const isDone = level >= m.level;
            const isHidden = m.hiddenUntil !== undefined && level < m.hiddenUntil;
            const Icon = isHidden ? Lock : m.Icon;
            return (
              <motion.li
                key={m.level}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 + i * 0.08 }}
                className={`relative flex items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-2xl border ${
                  isDone ? `bg-gradient-to-r ${m.tone.done}` : isHidden ? 'bg-white/50 border-dashed border-[#e2cfad]' : 'bg-white border-[#efe2c9]'
                }`}
              >
                <span
                  className={`relative z-10 grid place-items-center w-11 h-11 sm:w-12 sm:h-12 rounded-full shrink-0 ${
                    isDone ? `bg-gradient-to-b ${m.tone.icon} text-white` : 'bg-[#f3e6cc] text-[#b39770]'
                  }`}
                >
                  <Icon className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden />
                  {isDone && (
                    <span className="absolute -bottom-0.5 -right-0.5 grid place-items-center w-5 h-5 rounded-full bg-emerald-500 border-2 border-[#fffaf1]">
                      <Check className="w-3 h-3 text-white" strokeWidth={3} aria-hidden />
                    </span>
                  )}
                </span>
                <div className="min-w-0">
                  <p className={`text-[11px] sm:text-xs font-black ${isDone ? m.tone.text : 'text-[#a8865c]'}`}>
                    Lv.{m.level} {isDone ? '달성 완료 🎉' : isHidden ? `· Lv.${m.hiddenUntil} 달성 시 공개` : '달성 시 지급'}
                  </p>
                  <h3 className={`font-black text-[15px] sm:text-base leading-snug break-keep ${isHidden ? 'text-[#a8865c]' : ''}`}>
                    {isHidden ? '??? (비밀 보상)' : m.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs font-bold text-[#8a6a45] break-keep mt-0.5">
                    {isHidden ? '먼저 앞의 목표를 달성해 보세요!' : m.desc}
                  </p>
                </div>
              </motion.li>
            );
          })}
        </ol>
      </div>
    </GameModal>
  );
}
