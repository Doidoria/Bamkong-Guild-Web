'use client';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Package } from 'lucide-react';
import { InventoryItem } from '../constants/inventory';

interface RandomBoxEffectProps {
  item: InventoryItem | null;
  onClose: () => void;
}

export default function RandomBoxEffect({ item, onClose }: RandomBoxEffectProps) {
  const [step, setStep] = useState<'waiting' | 'opening' | 'opened'>('waiting');

  if (!item) return null;

  const handleBoxClick = () => {
    if (step !== 'waiting') return;
    setStep('opening');
    
    // 1.2초 동안 흔들리는 애니메이션 후 오픈 상태로 전환
    setTimeout(() => {
      setStep('opened');
    }, 1200);
  };

  return (
    <AnimatePresence>
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-[#2a1a0b]/75 backdrop-blur-[3px]"
      >
        <div className="relative flex flex-col items-center justify-center w-full h-full">
          
          {/* 빛 번짐 배경 효과 */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
            <motion.div 
              animate={{ 
                scale: step === 'opened' ? [1, 3, 2] : 1,
                opacity: step === 'opened' ? [0, 1, 0.4] : 0 
              }}
              transition={{ duration: 1.5, ease: 'easeOut' }}
              className="w-[50vw] h-[50vw] bg-amber-500/20 rounded-full blur-[100px]"
            />
          </div>

          {step !== 'opened' ? (
            <motion.div
              onClick={handleBoxClick}
              animate={step === 'opening' ? {
                x: [-10, 10, -10, 10, -5, 5, 0],
                y: [0, -10, 0, -10, 0],
                scale: [1, 1.1, 1.1, 1.1, 1],
              } : { 
                y: [0, -15, 0] 
              }}
              transition={step === 'opening' 
                ? { duration: 0.6, repeat: 1 } 
                : { duration: 2, repeat: Infinity, ease: 'easeInOut' }
              }
              className="relative cursor-pointer group z-10 flex flex-col items-center gap-6"
            >
              {/* 실제 프로젝트에서는 /images/room/random-box.png 와 같은 에셋 사용 권장 */}
              {/* 선물 상자: 리본 두른 양피지 상자 */}
              <div className="relative w-44 h-44 sm:w-48 sm:h-48 group-hover:scale-105 transition-transform">
                <div className="absolute inset-x-0 bottom-0 h-[72%] rounded-[1.4rem] bg-gradient-to-b from-[#fff3d6] to-[#f3d9a8] border-4 border-[#8a5a24] shadow-[0_20px_40px_-12px_rgba(0,0,0,0.6),0_0_40px_rgba(245,158,11,0.35)]" />
                <div className="absolute inset-x-[-6%] top-[18%] h-[22%] rounded-xl bg-gradient-to-b from-[#ffe7b3] to-[#f0c97f] border-4 border-[#8a5a24]" />
                <div className="absolute left-1/2 -translate-x-1/2 top-[18%] bottom-0 w-[18%] bg-gradient-to-b from-amber-400 to-orange-500 border-x-4 border-[#8a5a24]/40" />
                <div className="absolute left-1/2 -translate-x-1/2 top-[2%] text-5xl drop-shadow-md" aria-hidden>🎀</div>
                <Package className="absolute left-1/2 -translate-x-1/2 bottom-[16%] w-10 h-10 text-[#8a5a24]/40" aria-hidden />
              </div>
              <p className="text-amber-200 font-black text-xl animate-pulse [text-shadow:0_2px_8px_rgba(0,0,0,0.5)]">
                {step === 'waiting' ? '클릭해서 상자 열기!' : '두구두구두구...'}
              </p>
            </motion.div>
          ) : (
            <motion.div 
              initial={{ scale: 0, opacity: 0, y: 50 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ type: 'spring', damping: 15, stiffness: 100 }}
              className="relative z-10 flex flex-col items-center"
            >
              <div className="relative">
                <Sparkles className="absolute -top-10 -left-10 w-12 h-12 text-amber-300 animate-[spin_3s_linear_infinite]" />
                <Sparkles className="absolute -bottom-10 -right-10 w-16 h-16 text-yellow-400 animate-[spin_4s_linear_infinite_reverse]" />
                
                <img 
                  src={item.src} 
                  alt={item.name} 
                  className="w-64 h-64 object-contain drop-shadow-[0_0_50px_rgba(251,191,36,0.8)]"
                />
              </div>
              
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="mt-8 flex flex-col items-center gap-6"
              >
                <div className="text-center">
                  <p className="inline-block mb-3 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-sm font-black">NEW 가구 획득!</p>
                  <h2 className="text-3xl sm:text-4xl font-black text-white [text-shadow:0_3px_0_rgba(92,58,22,0.8)] mb-2">{item.name}</h2>
                  <p className="text-amber-200/90 font-bold">보관함에서 꺼내 방에 배치해 보세요</p>
                </div>
                
                <button 
                  onClick={onClose}
                  className="bg-gradient-to-b from-amber-400 to-orange-500 text-white font-black px-10 py-4 rounded-2xl text-xl border-b-[6px] border-orange-700/80 shadow-[0_0_30px_rgba(245,158,11,0.45)] [text-shadow:0_1px_0_rgba(124,45,18,0.4)] transition-all hover:brightness-105 active:translate-y-[3px] active:border-b-[3px]"
                >
                  방 꾸미기 시작
                </button>
              </motion.div>
            </motion.div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}