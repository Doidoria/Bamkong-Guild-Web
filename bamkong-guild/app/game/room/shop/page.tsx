// app/game/room/shop/page.tsx
'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Zap, Shirt, Coins, Check, BatteryCharging, ShoppingBag, Loader2, ZoomIn } from 'lucide-react';
import { toast } from 'sonner';
import { AP_ITEMS, SKIN_ITEMS, type ApShopItem, type SkinShopItem } from '@/app/game/growthConfig';
import { useBamkongGrowth } from '@/app/game/hooks/useBamkongGrowth';
import GameShell, { PANEL, PointsPill } from '@/app/game/components/GameShell';
import GameModal from '@/app/game/components/GameModal';
import ApGauge from '@/app/game/components/ApGauge';

type PendingPurchase = { kind: 'ap'; item: ApShopItem } | { kind: 'skin'; item: SkinShopItem };

const enter = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, delay: 0.04 * i, ease: [0.22, 1, 0.36, 1] as const },
});

export default function PointShopPage() {
  const { gamePoints, buyItem, ap, MAX_AP, inventory, isLoading } = useBamkongGrowth();
  const [pending, setPending] = useState<PendingPurchase | null>(null);
  const [isBuying, setIsBuying] = useState(false);

  const isApFull = ap >= MAX_AP;

  const requestBuyAp = (item: ApShopItem) => {
    if (isApFull) return toast.error('이미 행동력이 가득 차 있습니다!');
    if (gamePoints < item.cost) return toast.error('게임 포인트가 부족합니다!');
    setPending({ kind: 'ap', item });
  };

  // 보유·포인트 부족과 상관없이 크게 볼 수 있게 열고, 구매 가능 여부는 창 안에서 표시
  const openSkinPreview = (skin: SkinShopItem) => setPending({ kind: 'skin', item: skin });

  const confirmPurchase = async () => {
    if (!pending || isBuying) return;
    setIsBuying(true);
    try {
      if (await buyItem(pending.item.id)) {
        toast.success(
          pending.kind === 'ap'
            ? `${pending.item.name} 구매 완료! 행동력이 회복되었습니다.`
            : `${pending.item.name} 획득! 내 방 옷장에서 착용할 수 있습니다.`,
        );
        setPending(null);
      }
    } finally {
      setIsBuying(false);
    }
  };

  if (isLoading) {
    return (
      <GameShell backHref="/game/room" backLabel="방으로 돌아가기" backLabelShort="방으로">
        <div className="flex-1 grid place-items-center">
          <div className={`${PANEL} px-8 py-6 flex items-center gap-3`}>
            <Coins className="w-7 h-7 text-amber-500 animate-bounce" aria-hidden />
            <p className="font-black text-[#8a5a24]">상점 문 여는 중...</p>
          </div>
        </div>
      </GameShell>
    );
  }

  // 확인창 안의 AP 결과 (서버도 MAX_AP로 자름)
  const apAfter = pending?.kind === 'ap' ? Math.min(MAX_AP, ap + pending.item.ap) : null;
  const apWasted = pending?.kind === 'ap' ? ap + pending.item.ap - MAX_AP : 0;
  const isPendingOwned = pending?.kind === 'skin' && inventory.includes(pending.item.id);
  const shortage = pending ? Math.max(0, pending.item.cost - gamePoints) : 0;

  return (
    <GameShell
      backHref="/game/room"
      backLabel="방으로 돌아가기"
      backLabelShort="방으로"
      headerRight={<PointsPill points={gamePoints} />}
    >
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-16">
        <motion.div {...enter(0)} className="text-center mb-6 sm:mb-8">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#5c3a16] [text-shadow:0_2px_0_#fff,0_6px_18px_rgba(255,255,255,0.8)]">
            포인트 상점 <span aria-hidden>🛍️</span>
          </h1>
          <p className="mt-3 inline-block text-xs sm:text-sm font-bold text-[#8a6a45] bg-[#fffaf1]/90 border border-[#e8d5b5] px-4 py-2 rounded-full break-keep">
            오락실에서 모은 포인트로 행동력과 특별한 외형을 구매하세요
          </p>
        </motion.div>

        <div className="grid xl:grid-cols-2 gap-5 sm:gap-6">
          {/* 행동력 드링크 */}
          <motion.section {...enter(1)} aria-labelledby="shop-ap" className={`${PANEL} p-4 sm:p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 sm:mb-5 border-b border-dashed border-[#e8d5b5]">
              <h2 id="shop-ap" className="flex items-center gap-2 text-lg sm:text-xl font-black">
                <span className="grid place-items-center w-9 h-9 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 shadow-[0_2px_0_#b45309]">
                  <Zap className="w-[18px] h-[18px] text-white fill-white/40" aria-hidden />
                </span>
                행동력 드링크
              </h2>
              <ApGauge ap={ap} max={MAX_AP} compact className="bg-[#fbf1de] border border-[#efdfc2] rounded-full pl-1 pr-3 py-1" />
            </div>

            {isApFull && (
              <p className="mb-4 text-xs sm:text-sm font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-2xl px-4 py-2.5 break-keep">
                행동력이 가득 차 있어요. 온실에서 행동력을 쓴 뒤에 구매할 수 있어요.
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
              {AP_ITEMS.map((item, i) => {
                const lackPoints = gamePoints < item.cost;
                const disabled = isApFull || lackPoints;
                return (
                  <motion.button
                    key={item.id}
                    {...enter(2 + i)}
                    whileHover={disabled ? undefined : { y: -3 }}
                    whileTap={disabled ? undefined : { scale: 0.97 }}
                    onClick={() => requestBuyAp(item)}
                    aria-disabled={disabled}
                    className={`flex flex-col items-center gap-2 p-3 sm:p-4 rounded-2xl border-2 text-center transition-colors ${
                      disabled ? 'bg-[#f6ecd8] border-[#eadcc1] opacity-60' : 'bg-white border-[#efe2c9] hover:border-amber-300'
                    }`}
                  >
                    <span className={`grid place-items-center w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br ${item.color} shadow-lg ${item.shadow}`}>
                      <BatteryCharging className="w-7 h-7 sm:w-8 sm:h-8 text-white drop-shadow" aria-hidden />
                    </span>
                    <span className="font-black text-sm sm:text-[15px] leading-tight break-keep">{item.name}</span>
                    <span className="text-[11px] sm:text-xs font-black text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">행동력 +{item.ap}</span>
                    <span
                      className={`mt-1 w-full inline-flex items-center justify-center gap-1 py-2 rounded-xl font-black text-sm border-b-4 ${
                        disabled ? 'bg-[#e9dfcd] border-[#cbbb9f] text-[#a8957a]' : 'bg-gradient-to-b from-amber-400 to-orange-500 border-orange-700/80 text-white'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" aria-hidden /> {item.cost.toLocaleString()}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </motion.section>

          {/* 외형 부띠끄 */}
          <motion.section {...enter(2)} aria-labelledby="shop-skin" className={`${PANEL} p-4 sm:p-6`}>
            <div className="flex items-center justify-between gap-3 pb-4 mb-4 sm:mb-5 border-b border-dashed border-[#e8d5b5]">
              <h2 id="shop-skin" className="flex items-center gap-2 text-lg sm:text-xl font-black">
                <span className="grid place-items-center w-9 h-9 rounded-full bg-gradient-to-b from-violet-400 to-fuchsia-500 shadow-[0_2px_0_#7e22ce]">
                  <Shirt className="w-[18px] h-[18px] text-white" aria-hidden />
                </span>
                밤콩 부띠끄
              </h2>
              <span className="text-xs font-black text-[#8a6a45]">
                보유 {SKIN_ITEMS.filter((s) => inventory.includes(s.id)).length}/{SKIN_ITEMS.length}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-3 gap-3 sm:gap-4">
              {SKIN_ITEMS.map((skin, i) => {
                const isOwned = inventory.includes(skin.id);
                const lackPoints = gamePoints < skin.cost;
                return (
                  <motion.button
                    key={skin.id}
                    {...enter(3 + i)}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => openSkinPreview(skin)}
                    aria-label={`${skin.name} 크게 보기 (${isOwned ? '보유 중' : `${skin.cost.toLocaleString()}P`})`}
                    className={`relative flex flex-col items-center gap-2 p-3 sm:p-4 rounded-2xl border-2 text-center transition-colors ${
                      isOwned
                        ? 'bg-gradient-to-b from-emerald-50 to-white border-emerald-200 hover:border-emerald-300'
                        : lackPoints ? 'bg-[#f6ecd8] border-[#eadcc1]' : 'bg-white border-[#efe2c9] hover:border-violet-300'
                    }`}
                  >
                    <ZoomIn className="absolute top-2 right-2 w-4 h-4 text-[#b39770]" aria-hidden />
                    <span className="grid place-items-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[radial-gradient(circle_at_50%_40%,#fff7df,#f3e1bd)] border border-[#efe2c9]">
                      <img src={skin.src} alt="" className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow-[0_6px_6px_rgba(92,58,22,0.25)]" />
                    </span>
                    <span className="font-black text-sm sm:text-[15px] leading-tight break-keep">{skin.name}</span>
                    {isOwned ? (
                      <span className="mt-1 w-full inline-flex items-center justify-center gap-1 py-2 rounded-xl font-black text-sm bg-emerald-100 text-emerald-700">
                        <Check className="w-4 h-4" strokeWidth={3} aria-hidden /> 보유 중
                      </span>
                    ) : (
                      <span
                        className={`mt-1 w-full inline-flex items-center justify-center gap-1 py-2 rounded-xl font-black text-sm border-b-4 ${
                          lackPoints ? 'bg-[#e9dfcd] border-[#cbbb9f] text-[#a8957a]' : 'bg-gradient-to-b from-violet-400 to-fuchsia-500 border-purple-800/70 text-white'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5" aria-hidden /> {skin.cost.toLocaleString()}
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </motion.section>
        </div>
      </main>

      {/* 외형 미리보기 · 구매 확인 (브라우저 confirm 대신) */}
      <GameModal
        isOpen={pending !== null}
        onClose={() => setPending(null)}
        title={pending?.kind === 'skin' ? '외형 미리보기' : '구매할까요?'}
        Icon={pending?.kind === 'skin' ? Shirt : ShoppingBag}
        size="max-w-sm"
        closeDisabled={isBuying}
      >
        {pending && (
          <div className="p-5 sm:p-6 flex flex-col items-center gap-4 text-center">
            {pending.kind === 'ap' ? (
              <span className={`grid place-items-center w-20 h-20 rounded-3xl bg-gradient-to-br ${pending.item.color}`}>
                <BatteryCharging className="w-10 h-10 text-white" aria-hidden />
              </span>
            ) : (
              <span className="grid place-items-center w-full max-w-[20rem] aspect-square shrink-0 rounded-3xl bg-[radial-gradient(circle_at_50%_40%,#fff7df,#f3e1bd)] border border-[#efe2c9]">
                <img src={pending.item.src} alt={pending.item.name} className="w-[92%] h-[92%] object-contain drop-shadow-[0_10px_10px_rgba(92,58,22,0.25)]" />
              </span>
            )}
            <div>
              <p className="text-lg font-black">{pending.item.name}</p>
              {pending.kind === 'ap' ? (
                <p className="mt-1 text-sm font-bold text-[#8a6a45]">
                  행동력 {ap} → <b className="text-amber-700">{apAfter}</b>
                  {apWasted > 0 && <span className="block text-xs text-rose-600 mt-1">최대치를 넘는 {apWasted}칸은 사라져요</span>}
                </p>
              ) : (
                <p className="mt-1 text-sm font-bold text-[#8a6a45]">
                  {isPendingOwned ? '보유 중인 외형이에요. 내 방 옷장에서 입을 수 있어요' : '구매하면 내 방 옷장에서 바로 입을 수 있어요'}
                </p>
              )}
            </div>
            {!isPendingOwned && (
              <div className="w-full rounded-2xl bg-[#fbf1de] border border-[#efdfc2] px-4 py-2.5 text-sm font-bold flex justify-between tabular-nums">
                <span className="text-[#8a6a45]">{shortage > 0 ? '부족한 포인트' : '남는 포인트'}</span>
                {shortage > 0 ? (
                  <b className="text-rose-600">{shortage.toLocaleString()} P</b>
                ) : (
                  <span>
                    {gamePoints.toLocaleString()} → <b className="text-amber-700">{(gamePoints - pending.item.cost).toLocaleString()} P</b>
                  </span>
                )}
              </div>
            )}
            <div className="w-full grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setPending(null)}
                disabled={isBuying}
                className="py-3 rounded-2xl font-black bg-white text-[#5c3a16] border border-[#e8d5b5] border-b-4 border-b-[#d9c19a] hover:bg-[#fff6e6] active:translate-y-[2px] active:border-b-2 transition-all disabled:opacity-50"
              >
                {isPendingOwned ? '닫기' : '취소'}
              </button>
              <button
                onClick={confirmPurchase}
                disabled={isBuying || isPendingOwned || shortage > 0}
                className="inline-flex items-center justify-center gap-1.5 py-3 rounded-2xl font-black text-white bg-gradient-to-b from-amber-400 to-orange-500 border-b-4 border-orange-700/80 hover:brightness-105 active:translate-y-[2px] active:border-b-2 transition-all disabled:opacity-60"
              >
                {isBuying && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                {isPendingOwned ? '보유 중' : `${pending.item.cost.toLocaleString()}P 구매`}
              </button>
            </div>
          </div>
        )}
      </GameModal>
    </GameShell>
  );
}
