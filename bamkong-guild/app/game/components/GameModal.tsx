// app/game/components/GameModal.tsx
'use client';
import { useEffect, useId, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, type LucideIcon } from 'lucide-react';

interface GameModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  Icon?: LucideIcon;
  /** 헤더 아이콘 배경 (그라데이션 클래스) */
  iconTone?: string;
  /** 모달 너비 (예: 'max-w-md') */
  size?: string;
  /** 진행 중(캡처·전송 등)에는 닫기 막기 */
  closeDisabled?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

/** 게임 화면 공통 모달 (양피지 패널 + ESC/바깥 클릭 닫기 + 등장 애니메이션) */
export default function GameModal({
  isOpen, onClose, title, Icon, iconTone = 'from-amber-300 to-amber-500 shadow-[0_2px_0_#b45309]',
  size = 'max-w-md', closeDisabled, footer, children,
}: GameModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !closeDisabled) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, closeDisabled]);

  const requestClose = () => {
    if (!closeDisabled) onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="game-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={requestClose}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#2a1a0b]/60 backdrop-blur-[3px]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, scale: 0.92, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${size} max-h-[90dvh] flex flex-col overflow-hidden rounded-[1.75rem] bg-[#fffaf1] border border-[#e8d5b5] shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_30px_60px_-20px_rgba(42,26,11,0.6)] text-[#3d2a17]`}
          >
            <div aria-hidden className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-amber-300 via-orange-400 to-amber-300" />

            <header className="flex items-center gap-3 px-5 sm:px-6 pt-6 pb-4 border-b border-dashed border-[#e8d5b5]">
              {Icon && (
                <span className={`grid place-items-center w-9 h-9 rounded-full bg-gradient-to-b ${iconTone} shrink-0`}>
                  <Icon className="w-[18px] h-[18px] text-white" aria-hidden />
                </span>
              )}
              <h2 id={titleId} className="flex-1 min-w-0 text-lg sm:text-xl font-black truncate">{title}</h2>
              <button
                onClick={requestClose}
                disabled={closeDisabled}
                aria-label="닫기"
                className="grid place-items-center w-9 h-9 rounded-full text-[#8a6a45] hover:text-[#5c3a16] hover:bg-[#f3e6cc] transition-all hover:rotate-90 disabled:opacity-40 disabled:hover:rotate-0"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto score-scroll">{children}</div>

            {footer && (
              <footer className="px-5 sm:px-6 py-3 border-t border-dashed border-[#e8d5b5] bg-[#fbf1de]/70">{footer}</footer>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
