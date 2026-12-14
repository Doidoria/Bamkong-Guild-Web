// app/game/room/components/WardrobeModal.tsx
'use client';

import { motion } from 'framer-motion';
import { Lock, Check, Shirt } from 'lucide-react';
import GameModal from '../../components/GameModal';
import { MAX_SKIN_ID } from '../../growthConfig';

interface WardrobeModalProps {
  isOpen: boolean;
  onClose: () => void;
  unlockedSkins: number[];
  currentSkin: number;
  onSelectSkin: (id: number) => void;
}

const SKINS = Array.from({ length: MAX_SKIN_ID }, (_, i) => i + 1);

export default function WardrobeModal({ isOpen, onClose, unlockedSkins, currentSkin, onSelectSkin }: WardrobeModalProps) {
  const ownedCount = SKINS.filter((id) => unlockedSkins.includes(id)).length;

  return (
    <GameModal
      isOpen={isOpen}
      onClose={onClose}
      title="밤콩이 옷장"
      Icon={Shirt}
      size="max-w-3xl"
      footer={
        <p className="text-[11px] sm:text-xs font-bold text-[#a8865c] text-center break-keep">
          보유 외형 <span className="text-amber-700 font-black">{ownedCount}/{SKINS.length}</span> · 새 외형은 포인트 상점에서 구할 수 있어요
        </p>
      }
    >
      <div className="p-4 sm:p-6 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 sm:gap-4">
        {SKINS.map((skinId, i) => {
          const isUnlocked = unlockedSkins.includes(skinId);
          const isEquipped = currentSkin === skinId;

          return (
            <motion.button
              key={skinId}
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.03 * i }}
              whileHover={isUnlocked && !isEquipped ? { y: -3 } : undefined}
              whileTap={isUnlocked && !isEquipped ? { scale: 0.96 } : undefined}
              disabled={!isUnlocked || isEquipped}
              onClick={() => onSelectSkin(skinId)}
              aria-label={isUnlocked ? `외형 ${skinId}${isEquipped ? ' (착용 중)' : ' 입기'}` : `외형 ${skinId} (미해금)`}
              className={`relative aspect-square rounded-2xl border-2 overflow-hidden transition-colors ${
                isEquipped
                  ? 'border-amber-400 bg-gradient-to-b from-amber-50 to-amber-100 shadow-[0_0_0_3px_rgba(251,191,36,0.25)] cursor-default'
                  : isUnlocked
                    ? 'border-[#efe2c9] bg-white hover:border-amber-300'
                    : 'border-dashed border-[#e2cfad] bg-[#f6ecd8] cursor-not-allowed'
              }`}
            >
              <img
                src={`/images/evolutions/final-${skinId}.png`}
                alt=""
                className={`w-full h-full object-contain p-2.5 sm:p-3 ${
                  isUnlocked ? 'drop-shadow-[0_6px_6px_rgba(92,58,22,0.25)]' : 'brightness-0 opacity-15'
                }`}
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />

              {!isUnlocked && (
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid place-items-center w-8 h-8 rounded-full bg-[#fffaf1] border border-[#e2cfad] text-[#b39770]">
                    <Lock className="w-4 h-4" aria-hidden />
                  </span>
                </span>
              )}

              {isEquipped && (
                <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 bg-amber-500 text-white text-[10px] font-black pl-1 pr-1.5 py-0.5 rounded-full shadow">
                  <Check className="w-3 h-3" strokeWidth={3} aria-hidden /> 착용
                </span>
              )}
            </motion.button>
          );
        })}
      </div>
    </GameModal>
  );
}
