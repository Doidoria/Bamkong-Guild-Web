// app/game/room/page.tsx
'use client';

import { useState, useEffect, useRef, useMemo, useCallback, type PointerEvent as ReactPointerEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Save, Box, ChevronUp, ChevronDown, Package, Lock, Store, Hand, RotateCw, Archive, Sparkles } from 'lucide-react';
import { BOX_LEVEL_END, BOX_LEVEL_START, ROOM_EFFECTS, canUseRoomEffect, type RoomEffectId } from '../growthConfig';
import RoomEffectLayer from './components/RoomEffectLayer';
import { useBamkongGrowth } from '../hooks/useBamkongGrowth';
import { INVENTORY_ITEMS, findInventoryItem, type InventoryItem } from './constants/inventory';
import {
  GRID_SIZE,
  STAGE_H,
  STAGE_W,
  WALL_ELEVATION,
  Z,
  anchorOf,
  checkPlacement,
  findFreeSpot,
  polygonOf,
  rectOf,
  toGrid,
  toPercent,
  toScreen,
  type Point,
  type RoomItemPosition,
} from './roomGrid';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { getIsAdmin } from '../actions';
import { toast } from 'sonner';
import {
  adminResetSkins,
  adminSetRoomItems,
  adminUnlockAllSkins,
  giveGameUserPoints,
  resetGameUserMinigames,
  resetGameUserScorePlays,
} from '@/app/admin/game/actions';
import { claimLevelReward, equipSkin, loadRoom, saveRoomLayout, setRoomEffect } from './roomActions';
import Link from 'next/link';
import IsometricItem, { type ItemKeyAction } from './components/IsometricItem';
import RoamingCharacter, { type WalkTarget } from './components/RoamingCharacter';
import RoomStage from './components/RoomStage';
import ShareRoomModal from './components/ShareRoomModal';
import RandomBoxEffect from './components/RandomBoxEffect';
import AdminRoomPanel from './components/AdminRoomPanel';
import WardrobeModal from './components/WardrobeModal';
import { PILL, PointsPill } from '../components/GameShell';
const findItem = (itemId: string): InventoryItem | null => findInventoryItem(itemId) ?? null;

/** 드래그 중인 가구: 잡은 지점(타일 기준)과 미리보기 위치 */
interface DragState {
  id: string;
  grab: Point;
  preview: RoomItemPosition;
  valid: boolean;
}

const KEY_MOVES: Partial<Record<ItemKeyAction, [number, number]>> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

const layoutKey = (items: RoomItemPosition[]) =>
  JSON.stringify([...items].sort((a, b) => a.id.localeCompare(b.id)));

/** 옷 갈아입기 파티클: 렌더 중 Math.random 호출을 피하려고 모듈 로드 시 한 번만 계산 */
const EQUIP_PARTICLES = Array.from({ length: 24 }, (_, i) => {
  const angle = (i * 2 * Math.PI) / 24;
  const velocity = 150 + Math.random() * 200;
  return { x: Math.cos(angle) * velocity, y: Math.sin(angle) * velocity, scale: Math.random() * 1.5 + 0.5 };
});

/** 방 위에 떠 있는 3D 게임 버튼 공통 */
const ROOM_BUTTON =
  'inline-flex items-center justify-center gap-2 h-11 px-4 sm:px-5 rounded-2xl font-black text-sm sm:text-[15px] border-b-4 shadow-[0_10px_20px_-8px_rgba(0,0,0,0.55)] transition-[filter,transform,border-width] hover:brightness-105 active:translate-y-[2px] active:border-b-2 disabled:opacity-60';

export default function BamkongRoomPage() {
  const router = useRouter();
  const [placedItems, setPlacedItems] = useState<RoomItemPosition[]>([]);
  const [savedKey, setSavedKey] = useState('[]'); // 마지막으로 저장된 배치 (변경 여부 표시용)
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [roomEffect, setRoomEffectState] = useState<RoomEffectId>('none');
  const [isChangingEffect, setIsChangingEffect] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [walkTarget, setWalkTarget] = useState<WalkTarget | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const stageTapRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isNight, setIsNight] = useState(false);
  const [ownedItems, setOwnedItems] = useState<string[]>([]); // 보유한 가구 목록 상태
  const [rewardItem, setRewardItem] = useState<InventoryItem | null>(null);
  const [claimedLevelRewards, setClaimedLevelRewards] = useState<number[]>([]); // 이미 수령한 레벨 기록
  const { user, level, isEvolved, evolutionId, skinId, gamePoints } = useBamkongGrowth();

  const [isWardrobeOpen, setIsWardrobeOpen] = useState(false);
  const [unlockedSkins, setUnlockedSkins] = useState<number[]>([]); 
  const [currentSkin, setCurrentSkin] = useState<number | null>(null);
  const [showEquipEffect, setShowEquipEffect] = useState(false);

  useEffect(() => {
    if (isEvolved && evolutionId) {
      // 해금 목록에 없으면 내 기본 진화형을 추가
      setUnlockedSkins((prev) => 
        prev.includes(evolutionId) ? prev : [...prev, evolutionId]
      );
      // 착용 중인 스킨이 없다면 내 기본 진화형으로 자동 장착
      setCurrentSkin((prev) => prev === null ? (skinId ?? evolutionId) : prev);
    }
  }, [isEvolved, evolutionId, skinId]);

  const [isAdmin, setIsAdmin] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);

  useEffect(() => {
    getIsAdmin().then(setIsAdmin).catch(() => setIsAdmin(false));
  }, []);
  
  // 하단 인벤토리 슬라이드 상태 추가
  const [isInventoryOpen, setIsInventoryOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  
  const roomRef = useRef<HTMLElement>(null);

  // 관리자 패널: 보유/배치 강제 설정 (서버에서 관리자 검증)
  const syncAdminActionToDB = async (newOwned: string[], newPlaced: RoomItemPosition[]) => {
    if (!user?.id) return;
    const result = await adminSetRoomItems(user.id, newOwned, newPlaced);
    if (!result.ok) toast.error(result.message);
    else setSavedKey(layoutKey(newPlaced));
  };

  // 방 데이터 로드 (첫 방문이면 서버가 랜덤 가구를 지급하고 연출용 ID를 돌려줌)
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    (async () => {
      try {
        const result = await loadRoom();
        if (cancelled) return;
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        const room = result.data;
        setOwnedItems(room.ownedItems);
        setClaimedLevelRewards(room.claimedLevelRewards);
        setPlacedItems(room.placedItems);
        setSavedKey(layoutKey(room.placedItems));
        if (room.unlockedSkins.length > 0) setUnlockedSkins(room.unlockedSkins);
        if (room.equippedSkin !== null) setCurrentSkin(room.equippedSkin);
        setRoomEffectState(room.roomEffect);

        if (room.firstBoxItemId) {
          const item = findItem(room.firstBoxItemId);
          if (item) setRewardItem(item);
        }
      } catch (error) {
        console.error('방 데이터 불러오기 실패:', error);
        toast.error('방 데이터를 불러오지 못했습니다.');
      } finally {
        if (!cancelled) setIsInitialLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // 방 효과: 열린 효과만 순서대로 돌아가며 선택 (초월 보상 Lv.250 별빛 / Lv.280 눈)
  const unlockedEffects = ROOM_EFFECTS.filter((e) => canUseRoomEffect(level, e.id));
  const cycleRoomEffect = async () => {
    if (isChangingEffect || unlockedEffects.length < 2) return;
    const idx = unlockedEffects.findIndex((e) => e.id === roomEffect);
    const next = unlockedEffects[(idx + 1) % unlockedEffects.length].id;
    const prev = roomEffect;
    setRoomEffectState(next); // 바로 보여주고 실패하면 되돌림
    setIsChangingEffect(true);
    try {
      const result = await setRoomEffect(next);
      if (!result.ok) {
        setRoomEffectState(prev);
        toast.error(result.message);
      }
    } finally {
      setIsChangingEffect(false);
    }
  };

  // 받을 수 있는 레벨 보상 (버튼 표시용, 실제 판정은 서버)
  const pendingMilestones = useMemo(() => {
    const milestones: number[] = [];
    for (let i = BOX_LEVEL_START; i <= Math.min(level, BOX_LEVEL_END); i += 10) {
      if (!claimedLevelRewards.includes(i)) milestones.push(i);
    }
    return milestones;
  }, [level, claimedLevelRewards]);

  // 레벨 보상 상자: 서버가 미보유 가구 중 랜덤으로 지급 → 연출만 클라이언트
  const handleOpenLevelReward = async () => {
    if (pendingMilestones.length === 0 || isClaiming) return;
    setIsClaiming(true);
    try {
      const result = await claimLevelReward();
      if (!result.ok) {
        toast(result.message);
        return;
      }
      setOwnedItems(result.data.ownedItems);
      setClaimedLevelRewards(result.data.claimedLevelRewards);
      const item = findItem(result.data.itemId);
      if (item) setRewardItem(item);
    } catch (error) {
      console.error('레벨 보상 수령 실패:', error);
      toast.error('서버와 통신하지 못했습니다.');
    } finally {
      setIsClaiming(false);
    }
  };

  // 상자 연출 닫기 (저장은 이미 서버에서 완료됨)
  const handleClaimReward = () => {
    setRewardItem(null);
  };

  /** 보관함 ↔ 방: 꺼낼 때는 기본 위치 근처의 빈칸에 놓음 */
  const toggleItemPlacement = (itemId: string) => {
    const exists = placedItems.some((item) => item.id === itemId);
    if (exists) {
      setPlacedItems((prev) => prev.filter((item) => item.id !== itemId));
      if (selectedId === itemId) setSelectedId(null);
      return;
    }
    const item = findInventoryItem(itemId);
    if (!item) return;
    const spot = findFreeSpot(itemId, { gx: item.defaultCell[0], gy: item.defaultCell[1] }, placedItems);
    if (!spot) {
      toast('방에 빈 자리가 없어요. 다른 가구를 먼저 보관함에 넣어 주세요.');
      return;
    }
    setPlacedItems((prev) => [...prev, spot]);
    setSelectedId(itemId);
  };

  const handleItemInteract = (itemId: string) => {
    if (itemId === 'camera_01') {
      setIsShareModalOpen(true);
    } else if (itemId === 'bed_01' || itemId === 'window_01') {
      setIsNight((prev) => !prev);
    } else if (itemId === 'album_01') {
      router.push('/album'); 
    } else if (itemId === 'closet_01') {
      setIsWardrobeOpen(true);
    }
  };

    // 옷 갈아입기: 화면 먼저 바꾸고, 서버에서 거절되면 되돌림
  const handleEquipSkin = async (skinId: number) => {
    const prevSkin = currentSkin;
    setCurrentSkin(skinId);

    // 파티클 이펙트 On -> 1.5초 후 Off
    setShowEquipEffect(true);
    setTimeout(() => setShowEquipEffect(false), 1500);

    try {
      const result = await equipSkin(skinId);
      if (!result.ok) {
        setCurrentSkin(prevSkin);
        toast.error(result.message);
      }
    } catch (error) {
      console.error('스킨 장착 저장 실패:', error);
      setCurrentSkin(prevSkin);
      toast.error('서버와 통신하지 못했습니다.');
    }
  };

    const handleAdminUnlockAllSkins = async () => {
    if (!user?.id) return;
    const result = await adminUnlockAllSkins(user.id);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setUnlockedSkins(result.data);
    toast.success(`모든 외형(1~${result.data.length}번)이 성공적으로 해금되었습니다! ✨`);
  };

  // 관리자용: 외형 강제 초기화 (기본 진화형 1개로 롤백)
  const handleAdminResetSkins = async () => {
    if (!user?.id) return;
    const result = await adminResetSkins(user.id);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setUnlockedSkins([result.data]);
    setCurrentSkin(result.data);
    toast.info('외형이 기본 진화형으로 초기화되었습니다. 🔄');
  };

  /** 화면 좌표(client px) → 스테이지 좌표(1920x1080 기준 px) */
  const clientToStage = useCallback((clientX: number, clientY: number): Point | null => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * STAGE_W,
      y: ((clientY - rect.top) / rect.height) * STAGE_H,
    };
  }, []);

  /** 포인터가 가리키는 타일 좌표 (벽 장식은 벽 높이만큼 내려서 바닥 기준으로) */
  const pointerToGrid = (item: InventoryItem, clientX: number, clientY: number): Point | null => {
    const p = clientToStage(clientX, clientY);
    if (!p) return null;
    return toGrid(p.x, item.layer === 'wall' ? p.y + WALL_ELEVATION : p.y);
  };

  /** 다른 가구를 건드리지 않고 한 가구만 바꿈 (놓을 수 없으면 false) */
  const tryUpdateItem = (next: RoomItemPosition): boolean => {
    const others = placedItems.filter((p) => p.id !== next.id);
    if (checkPlacement(next, others) !== null) return false;
    setPlacedItems((prev) => prev.map((p) => (p.id === next.id ? next : p)));
    return true;
  };

  const handleDragStart = (id: string, clientX: number, clientY: number) => {
    const item = findInventoryItem(id);
    const pos = placedItems.find((p) => p.id === id);
    const g = item && pointerToGrid(item, clientX, clientY);
    if (!item || !pos || !g) return;
    const r = rectOf(item, pos);
    setDrag({ id, grab: { x: g.x - r.gx, y: g.y - r.gy }, preview: pos, valid: true });
  };

  const handleDragMove = (id: string, clientX: number, clientY: number) => {
    const item = findInventoryItem(id);
    const g = item && pointerToGrid(item, clientX, clientY);
    if (!item || !g) return;

    setDrag((prev) => {
      if (!prev || prev.id !== id) return prev;
      const r = rectOf(item, prev.preview);
      const clampCell = (v: number, size: number) => Math.min(GRID_SIZE - size, Math.max(0, Math.round(v)));
      const preview: RoomItemPosition = {
        ...prev.preview,
        gx: item.layer === 'wall' ? 0 : clampCell(g.x - prev.grab.x, r.w),
        gy: clampCell(g.y - prev.grab.y, r.d),
      };
      if (preview.gx === prev.preview.gx && preview.gy === prev.preview.gy) return prev;
      const others = placedItems.filter((p) => p.id !== id);
      return { ...prev, preview, valid: checkPlacement(preview, others) === null };
    });
  };

  const handleDragEnd = (id: string) => {
    if (!drag || drag.id !== id) return;
    if (drag.valid) {
      setPlacedItems((prev) => prev.map((p) => (p.id === id ? drag.preview : p)));
    } else {
      toast('여기에는 놓을 수 없어요. 다른 가구와 겹치지 않는 곳에 놓아 주세요.');
    }
    setDrag(null);
  };

  const handleRotate = (id: string) => {
    const item = findInventoryItem(id);
    const pos = placedItems.find((p) => p.id === id);
    if (!item || !pos || item.layer === 'wall') return;

    const flipped = { ...pos, flip: !pos.flip };
    if (tryUpdateItem(flipped)) return;
    // 그 자리에서 돌릴 공간이 없으면 가까운 빈칸에서 돌림
    const others = placedItems.filter((p) => p.id !== id);
    const spot = findFreeSpot(id, flipped, others);
    if (spot && spot.flip === flipped.flip) tryUpdateItem(spot);
    else toast('돌릴 공간이 부족해요. 주변 가구를 조금 옮겨 주세요.');
  };

  const handleStore = (id: string) => {
    setPlacedItems((prev) => prev.filter((p) => p.id !== id));
    setSelectedId(null);
  };

  const handleKeyAction = (id: string, action: ItemKeyAction) => {
    const move = KEY_MOVES[action];
    if (move) {
      const pos = placedItems.find((p) => p.id === id);
      const item = findInventoryItem(id);
      if (!pos || !item) return;
      const [dx, dy] = item.layer === 'wall' ? [0, move[0] + move[1]] : move;
      tryUpdateItem({ ...pos, gx: pos.gx + dx, gy: pos.gy + dy });
    } else if (action === 'rotate') handleRotate(id);
    else if (action === 'store') handleStore(id);
    else if (action === 'interact') handleItemInteract(id);
  };

  // 빈 바닥 탭: 선택 해제 + 캐릭터 이동 (스크롤로 끝난 터치는 pointercancel이라 여기 안 옴)
  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    stageTapRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const handleStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const tap = stageTapRef.current;
    stageTapRef.current = null;
    if (!tap || tap.id !== e.pointerId || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) return;
    setSelectedId(null);
    const p = clientToStage(e.clientX, e.clientY);
    if (!p) return;
    const g = toGrid(p.x, p.y);
    if (g.x >= 0 && g.y >= 0 && g.x <= GRID_SIZE && g.y <= GRID_SIZE) {
      setWalkTarget({ x: g.x, y: g.y, nonce: Date.now() });
    }
  };

    const handleSaveRoom = async () => {
    if (!user?.id) return;

    setIsSaving(true);
    try {
      const result = await saveRoomLayout(placedItems);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setPlacedItems(result.data);
      setSavedKey(layoutKey(result.data));
      toast.success('밤콩이의 방이 예쁘게 저장되었습니다! 🌰');
    } catch (error) {
      console.error('방 저장 실패:', error);
      toast.error('방 저장에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isInitialLoading) {
    return (
      <div className="h-dvh w-full bg-[#1f150c] flex items-center justify-center font-sans">
        <div className="flex items-center gap-3 px-8 py-6 rounded-[1.75rem] bg-[#fffaf1] border border-[#e8d5b5] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)]">
          <span className="text-3xl animate-bounce" aria-hidden>🚪</span>
          <p className="font-black text-[#8a5a24]">밤콩이 방의 문을 여는 중...</p>
        </div>
      </div>
    );
  }

  const ownedInventory = INVENTORY_ITEMS.filter((item) => ownedItems.includes(item.id));
  const placedCount = placedItems.length;
  const isDirty = layoutKey(placedItems) !== savedKey;
  const shownItems = drag
    ? placedItems.map((p) => (p.id === drag.id ? drag.preview : p))
    : placedItems;
  const selectedItem = selectedId ? findInventoryItem(selectedId) : undefined;
  const selectedPos = selectedId ? shownItems.find((p) => p.id === selectedId) : undefined;
  const guideItem = drag ? findInventoryItem(drag.id) : selectedItem;
  const guidePos = drag ? drag.preview : selectedPos;

  return (
    <MotionConfig reducedMotion="user">
    <div className="h-dvh w-full bg-[#1f150c] font-sans text-[#3d2a17] selection:bg-amber-200 overflow-hidden relative flex flex-col">
      {/* 상단 네비게이션 */}
      <header className="absolute top-0 w-full z-[60] p-4 sm:p-6 flex justify-between items-start gap-3 pointer-events-none">
        <div className="flex flex-col items-start gap-2.5 pointer-events-auto">
          <Link href="/game" className={`${PILL} group hover:bg-white transition-colors`}>
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" aria-hidden />
            <span className="hidden sm:inline">온실로 돌아가기</span>
            <span className="sm:hidden">온실로</span>
          </Link>
          <PointsPill points={gamePoints} />
        </div>

        <div className="flex flex-col items-stretch gap-2.5 pointer-events-auto">
          <button
            onClick={handleSaveRoom}
            disabled={isSaving}
            className={`${ROOM_BUTTON} relative bg-gradient-to-b from-amber-400 to-orange-500 border-orange-700/80 text-white [text-shadow:0_1px_0_rgba(124,45,18,0.35)]`}
          >
            <Save className="w-4 h-4" aria-hidden />
            {isSaving ? '저장 중...' : '배치 저장'}
            {isDirty && !isSaving && (
              <span className="absolute -top-1.5 -right-1.5 flex h-3.5 w-3.5" aria-label="저장하지 않은 변경 사항이 있어요">
                <span className="absolute inset-0 rounded-full bg-red-400 opacity-75 motion-safe:animate-ping" />
                <span className="relative h-3.5 w-3.5 rounded-full bg-red-500 border-2 border-white" />
              </span>
            )}
          </button>
          <Link
            href="/game/room/shop"
            className={`${ROOM_BUTTON} bg-gradient-to-b from-[#6b4423] to-[#4a2e15] border-[#2e1b0b] text-amber-300`}
          >
            <Store className="w-4 h-4" aria-hidden />
            포인트 상점
          </Link>
          {unlockedEffects.length > 1 && (
            <button
              onClick={cycleRoomEffect}
              disabled={isChangingEffect}
              aria-label={`방 효과 바꾸기 (지금: ${ROOM_EFFECTS.find((e) => e.id === roomEffect)?.name})`}
              className={`${ROOM_BUTTON} bg-gradient-to-b from-indigo-400 to-violet-600 border-indigo-900/80 text-white`}
            >
              <Sparkles className="w-4 h-4" aria-hidden />
              {ROOM_EFFECTS.find((e) => e.id === roomEffect)?.name}
            </button>
          )}

          <AnimatePresence>
            {pendingMilestones.length > 0 && (
              <motion.button
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1, y: [0, -4, 0] }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ y: { duration: 1.4, repeat: Infinity, ease: 'easeInOut' } }}
                onClick={handleOpenLevelReward}
                disabled={isClaiming}
                className={`${ROOM_BUTTON} relative h-auto py-2.5 bg-gradient-to-b from-violet-400 to-fuchsia-500 border-purple-800/80 text-white`}
              >
                <Package className="w-5 h-5" aria-hidden />
                <span className="text-left leading-tight">
                  <span className="block">{isClaiming ? '상자 여는 중...' : '레벨 보상 상자'}</span>
                  <span className="block text-[11px] font-bold text-white/80">Lv.{pendingMilestones[0]} 달성</span>
                </span>
                {pendingMilestones.length > 1 && (
                  <span className="absolute -top-2 -right-2 grid place-items-center min-w-6 h-6 px-1.5 rounded-full bg-red-500 border-2 border-white text-[11px]">
                    {pendingMilestones.length}
                  </span>
                )}
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </header>

      {isAdmin && (
        <AdminRoomPanel 
          ownedItems={ownedItems}
          setOwnedItems={setOwnedItems}
          placedItems={placedItems}
          setPlacedItems={setPlacedItems}
          onSave={syncAdminActionToDB}
          onUnlockAllSkins={handleAdminUnlockAllSkins}
          onResetSkins={handleAdminResetSkins}
          onGivePoints={async () => {
            if (!user) return;
            const result = await giveGameUserPoints(user.id, 10000);
            if (result.ok) toast.success('10,000 포인트가 지급되었습니다! 새로고침 후 상점을 확인해 보세요.');
            else toast.error(result.message);
          }}
          onResetScorePlays={async () => {
            if (!user) return;
            const result = await resetGameUserScorePlays(user.id);
            if (result.ok) toast.success('오락실 도전 횟수가 초기화되었습니다.');
            else toast.error(result.message);
          }}
          onResetDailyMinigames={async () => {
            if (!user) return;
            const result = await resetGameUserMinigames(user.id);
            if (result.ok) toast.success('충전소 참여 기록이 초기화되었습니다.');
            else toast.error(result.message);
          }}
        />
      )}

      {/* 메인 방 렌더링 영역 */}
      <main ref={roomRef} className="flex-1 w-full h-full relative z-10">
        <RoomStage stageRef={stageRef} isNight={isNight}>
          <div
            className="absolute inset-0"
            onPointerDown={handleStagePointerDown}
            onPointerUp={handleStagePointerUp}
          >
            <img src="/images/room/isometric-room-bg.jpg" alt="" draggable={false} className="absolute inset-0 w-full h-full pointer-events-none select-none" />
            <div
              className={`absolute inset-0 bg-indigo-950/50 mix-blend-multiply pointer-events-none transition-opacity duration-1000 ${isNight ? 'opacity-100' : 'opacity-0'}`}
              style={{ zIndex: Z.night }}
            />
            <RoomEffectLayer effect={roomEffect} />

            {/* 배치 가이드: 드래그 중엔 바닥 칸 + 놓일 자리, 선택만 했을 땐 차지한 칸 */}
            {guideItem && guidePos && (
              <PlacementGuide item={guideItem} pos={guidePos} showGrid={!!drag} valid={drag ? drag.valid : true} />
            )}

            {shownItems.map((pos) => {
              const item = findInventoryItem(pos.id);
              if (!item) return null;
              return (
                <IsometricItem
                  key={pos.id}
                  item={item}
                  pos={pos}
                  isNight={isNight}
                  isSelected={selectedId === pos.id}
                  isDragging={drag?.id === pos.id}
                  isInvalid={drag?.id === pos.id && !drag.valid}
                  onSelect={setSelectedId}
                  onInteract={handleItemInteract}
                  onDragStart={handleDragStart}
                  onDragMove={handleDragMove}
                  onDragEnd={handleDragEnd}
                  onKeyAction={handleKeyAction}
                />
              );
            })}

            {/* 선택한 가구 도구 (회전 / 보관) */}
            {selectedItem && selectedPos && !drag && (
              <ItemToolbar
                item={selectedItem}
                pos={selectedPos}
                onRotate={() => handleRotate(selectedItem.id)}
                onStore={() => handleStore(selectedItem.id)}
              />
            )}

            <RoamingCharacter
              level={level}
              isEvolved={isEvolved}
              evolutionId={currentSkin || evolutionId}
              userName={user?.guildNickname || user?.name || '밤콩이'}
              placedItems={placedItems}
              walkTarget={walkTarget}
            />

            {/* 오락실 포탈: 계단 쪽 출구 (그리드 밖 고정 위치) */}
            <div
              className="absolute w-[6.67%]"
              style={{ left: '70%', top: '85%', zIndex: Z.portal }}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
            >
              {level >= 110 ? (
                <Link href="/game/room/minigames" aria-label="밤콩 오락실 포탈 (포인트 획득처)" className="relative block group cursor-pointer hover:scale-105 transition-transform">
                  <img src="/images/room/portal.png" alt="" draggable={false} className="w-full drop-shadow-[0_0_20px_rgba(167,139,250,0.6)] animate-[pulse_3s_infinite]" />
                  <PortalTooltip title="밤콩 오락실 포탈" sub="💰 포인트 획득처" />
                </Link>
              ) : (
                <div className="relative group cursor-not-allowed" aria-label="포탈 잠김: Lv.110 달성 시 해금">
                  <div className="relative flex items-center justify-center">
                    <img src="/images/room/portal.png" alt="" draggable={false} className="w-full opacity-40 grayscale blur-[2px]" />
                    <span className="absolute grid place-items-center w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#fffaf1]/90 border border-[#e8d5b5] text-[#8a6a45]">
                      <Lock className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden />
                    </span>
                  </div>
                  <PortalTooltip title="🔒 Lv.110 달성 시 해금" sub="포인트 획득처" locked />
                </div>
              )}
            </div>
          </div>
        </RoomStage>
      </main>

      <AnimatePresence>
        {showEquipEffect && (
          <div className="fixed inset-0 z-[150] pointer-events-none flex items-center justify-center">
            {EQUIP_PARTICLES.map((p, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 1, scale: 0, x: 0, y: 0 }}
                animate={{ opacity: 0, scale: p.scale, x: p.x, y: p.y }}
                transition={{ duration: 1.2, ease: 'easeOut' }}
                className="absolute w-3 h-3 bg-amber-400 rounded-full shadow-[0_0_15px_#fbbf24]"
              />
            ))}
          </div>
        )}
      </AnimatePresence>

      <WardrobeModal 
        isOpen={isWardrobeOpen}
        onClose={() => setIsWardrobeOpen(false)}
        unlockedSkins={unlockedSkins}
        currentSkin={currentSkin || 1}
        onSelectSkin={handleEquipSkin}
      />

      {/* 공유 모달 */}
      {isShareModalOpen && (
        <ShareRoomModal 
          roomRef={roomRef} 
          onClose={() => setIsShareModalOpen(false)} 
          userName={user?.guildNickname || user?.name || '밤콩이'} 
        />
      )}

      {/* 하단 보관함 슬라이드 */}
      <footer
        className={`fixed bottom-0 left-0 w-full z-[60] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isInventoryOpen ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="absolute bottom-full left-1/2 -translate-x-1/2">
          <button
            onClick={() => setIsInventoryOpen(!isInventoryOpen)}
            aria-expanded={isInventoryOpen}
            aria-controls="room-inventory"
            className="flex items-center gap-2 whitespace-nowrap bg-[#fffaf1] hover:bg-white text-[#5c3a16] pl-3 pr-4 sm:pl-4 sm:pr-5 py-2.5 sm:py-3 rounded-t-2xl border border-[#e8d5b5] border-b-0 shadow-[0_-10px_24px_-8px_rgba(0,0,0,0.4)] transition-colors"
          >
            <span className="grid place-items-center w-7 h-7 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 shadow-[0_2px_0_#b45309]">
              <Box className="w-4 h-4 text-white" aria-hidden />
            </span>
            <span className="font-black">{isInventoryOpen ? '보관함 닫기' : '보관함 열기'}</span>
            <span className="text-xs font-black text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full tabular-nums">
              {placedCount}/{ownedInventory.length}
            </span>
            {isInventoryOpen ? <ChevronDown className="w-5 h-5" aria-hidden /> : <ChevronUp className="w-5 h-5" aria-hidden />}
          </button>
        </div>

        <div id="room-inventory" className="w-full bg-[#fffaf1] border-t border-[#e8d5b5] shadow-[0_-20px_40px_rgba(0,0,0,0.35)]">
          <div aria-hidden className="h-1.5 bg-gradient-to-r from-amber-300 via-orange-400 to-amber-300" />
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-6 sm:pb-8">
            <p className="flex items-center gap-1.5 mb-3 text-xs sm:text-sm font-bold text-[#8a6a45] break-keep">
              <Hand className="w-4 h-4 shrink-0" aria-hidden />
              가구를 눌러 꺼내거나 넣고, 방에서 끌어서 칸에 맞춰 옮겨 보세요. 가구를 누르면 회전할 수 있어요. 다 꾸몄다면 <b className="text-amber-700">배치 저장</b>!
            </p>
            {ownedInventory.length === 0 ? (
              <p className="py-8 text-center text-sm font-bold text-[#a8865c]">아직 가구가 없어요. 레벨 보상 상자로 가구를 모아 보세요!</p>
            ) : (
              <div className="flex gap-3 overflow-x-auto pb-2 score-scroll">
                {ownedInventory.map((item) => {
                  const isPlaced = placedItems.some((p) => p.id === item.id);
                  return (
                    <button
                      key={item.id}
                      onClick={() => toggleItemPlacement(item.id)}
                      aria-pressed={isPlaced}
                      className={`group relative shrink-0 w-24 h-28 sm:w-28 sm:h-32 rounded-2xl border-2 transition-all flex flex-col items-center justify-center gap-2 ${
                        isPlaced
                          ? 'bg-gradient-to-b from-amber-50 to-amber-100 border-amber-400 shadow-[0_0_0_3px_rgba(251,191,36,0.2)]'
                          : 'bg-white border-[#efe2c9] hover:border-amber-300 hover:-translate-y-1'
                      }`}
                    >
                      {isPlaced && (
                        <span className="absolute top-1.5 right-1.5 bg-amber-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">배치됨</span>
                      )}
                      <img src={item.src} alt="" style={item.filter ? { filter: item.filter } : undefined} className="w-12 h-12 object-contain drop-shadow-[0_4px_4px_rgba(92,58,22,0.25)] group-hover:scale-110 transition-transform" />
                      <span className={`text-[11px] sm:text-xs font-black text-center break-keep px-2 leading-tight ${isPlaced ? 'text-amber-800' : 'text-[#5c3a16]'}`}>
                        {item.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </footer>
      {rewardItem && (
        <RandomBoxEffect 
          item={rewardItem} 
          onClose={handleClaimReward} 
        />
      )}
    </div>
    </MotionConfig>
  );
}

function PortalTooltip({ title, sub, locked }: { title: string; sub: string; locked?: boolean }) {
  return (
    <span className="absolute -top-14 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity pointer-events-none flex flex-col items-center gap-0.5 whitespace-nowrap px-3 py-2 rounded-xl bg-[#fffaf1] border border-[#e8d5b5] shadow-lg">
      <span className={`text-sm font-black ${locked ? 'text-[#8a6a45]' : 'text-[#3d2a17]'}`}>{title}</span>
      <span className="text-xs font-black text-amber-700">{sub}</span>
      <span aria-hidden className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 bg-[#fffaf1] border-b border-r border-[#e8d5b5]" />
    </span>
  );
}

/** SVG polygon points 문자열 (1920x1080 viewBox 기준) */
const toPoints = (points: Point[]) => points.map((p) => `${p.x},${p.y}`).join(' ');

/** 배치 가이드: 바닥 칸 격자 + 가구가 차지하는(놓일) 칸 */
function PlacementGuide({ item, pos, showGrid, valid }: {
  item: InventoryItem;
  pos: RoomItemPosition;
  showGrid: boolean;
  valid: boolean;
}) {
  const lines = useMemo(() => {
    const out: [Point, Point][] = [];
    for (let i = 0; i <= GRID_SIZE; i++) {
      out.push([toScreen(i, 0), toScreen(i, GRID_SIZE)]);
      out.push([toScreen(0, i), toScreen(GRID_SIZE, i)]);
    }
    return out;
  }, []);
  const color = valid ? '74,222,128' : '248,113,113';

  return (
    <svg
      viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: Z.guide }}
      aria-hidden
    >
      {showGrid &&
        lines.map(([a, b], i) => (
          <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(255,250,241,0.28)" strokeWidth={1.5} />
        ))}
      <polygon
        points={toPoints(polygonOf(rectOf(item, pos)))}
        fill={`rgba(${color},${showGrid ? 0.35 : 0.18})`}
        stroke={`rgba(${color},0.9)`}
        strokeWidth={3}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 선택한 가구 아래에 뜨는 도구 */
function ItemToolbar({ item, pos, onRotate, onStore }: {
  item: InventoryItem;
  pos: RoomItemPosition;
  onRotate: () => void;
  onStore: () => void;
}) {
  const anchor = toPercent(anchorOf(item, pos));
  const button =
    'inline-flex items-center gap-1 h-8 px-2.5 rounded-xl text-xs font-black border-b-2 shadow-md transition-[filter,transform] hover:brightness-105 active:translate-y-px';
  return (
    <div
      className="absolute flex gap-1.5 -translate-x-1/2 translate-y-2"
      style={{ left: `${anchor.left}%`, top: `${anchor.top}%`, zIndex: Z.toolbar }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      {item.layer !== 'wall' && (
        <button type="button" onClick={onRotate} className={`${button} bg-[#fffaf1] border-[#d9bf94] text-[#5c3a16]`}>
          <RotateCw className="w-3.5 h-3.5" aria-hidden />
          회전
        </button>
      )}
      <button type="button" onClick={onStore} className={`${button} bg-[#fffaf1] border-[#d9bf94] text-[#5c3a16]`}>
        <Archive className="w-3.5 h-3.5" aria-hidden />
        보관
      </button>
    </div>
  );
}
