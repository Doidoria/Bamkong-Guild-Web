// app/game/components/PerkModal.tsx
'use client';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import GameModal from './GameModal';
import type { LevelPerk } from '../growthConfig';

interface PerkModalProps {
  perk: LevelPerk | null;
  onClose: () => void;
}

/** 초월 보상(Lv.210~300) 달성 축하 */
export default function PerkModal({ perk, onClose }: PerkModalProps) {
  return (
    <GameModal
      isOpen={perk !== null}
      onClose={onClose}
      title={perk ? `Lv.${perk.level} 초월 보상` : ''}
      Icon={Sparkles}
      iconTone="from-violet-400 to-fuchsia-500 shadow-[0_2px_0_#7e22ce]"
      footer={
        <button
          onClick={onClose}
          className="w-full py-3 rounded-2xl font-black text-white bg-gradient-to-b from-violet-400 to-fuchsia-500 border-b-4 border-purple-800/70 active:translate-y-0.5 active:border-b-2 transition-all"
        >
          좋아요!
        </button>
      }
    >
      {perk && (
        <div className="px-6 py-7 flex flex-col items-center text-center gap-3">
          <motion.span
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 14 }}
            className="text-6xl drop-shadow-[0_8px_10px_rgba(126,34,206,0.35)]"
            aria-hidden
          >
            {perk.emoji}
          </motion.span>
          <p className="text-2xl font-black text-violet-800">{perk.name}</p>
          <p className="text-sm font-bold text-[#8a6a45] break-keep leading-relaxed">{perk.desc}</p>
        </div>
      )}
    </GameModal>
  );
}
