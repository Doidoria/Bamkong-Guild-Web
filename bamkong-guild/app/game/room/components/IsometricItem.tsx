// app/game/room/components/IsometricItem.tsx
'use client';

import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import type { InventoryItem } from '../constants/inventory';
import { STAGE_W, anchorOf, depthOf, toPercent, type RoomItemPosition } from '../roomGrid';

/** 이 거리(px) 이상 움직여야 드래그로 판단 — 그 전에 손을 떼면 클릭(상호작용) */
const DRAG_THRESHOLD = 6;

export type ItemKeyAction = 'up' | 'down' | 'left' | 'right' | 'rotate' | 'store' | 'interact';

interface IsometricItemProps {
  item: InventoryItem;
  pos: RoomItemPosition;
  isNight: boolean;
  isSelected: boolean;
  isDragging: boolean;
  /** 드래그 중 현재 위치에 놓을 수 없음 (빨간 표시) */
  isInvalid: boolean;
  onSelect: (id: string) => void;
  onInteract: (id: string) => void;
  onDragStart: (id: string, clientX: number, clientY: number) => void;
  onDragMove: (id: string, clientX: number, clientY: number) => void;
  onDragEnd: (id: string) => void;
  onKeyAction: (id: string, action: ItemKeyAction) => void;
}

const KEY_ACTIONS: Record<string, ItemKeyAction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  r: 'rotate',
  R: 'rotate',
  Delete: 'store',
  Backspace: 'store',
  Enter: 'interact',
  ' ': 'interact',
};

export default function IsometricItem({
  item, pos, isNight, isSelected, isDragging, isInvalid,
  onSelect, onInteract, onDragStart, onDragMove, onDragEnd, onKeyAction,
}: IsometricItemProps) {
  const pointer = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null);

  const anchor = toPercent(anchorOf(item, pos));
  const isRug = item.layer === 'rug';

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false };
    onSelect(item.id);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    if (!p.dragging) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_THRESHOLD) return;
      p.dragging = true;
      onDragStart(item.id, p.x, p.y);
    }
    onDragMove(item.id, e.clientX, e.clientY);
  };

  const finishPointer = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    e.stopPropagation();
    pointer.current = null;
    if (p.dragging) onDragEnd(item.id);
    else if (!cancelled) onInteract(item.id);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const action = KEY_ACTIONS[e.key];
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    onKeyAction(item.id, action);
  };

  const shadow = isNight && item.isLightSource
    ? 'drop-shadow-[0_0_25px_rgba(251,191,36,0.8)] brightness-125'
    : isRug
      ? ''
      : 'drop-shadow-[0_12px_10px_rgba(0,0,0,0.35)]';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${item.name} — 끌어서 옮기기, 방향키 이동, R 회전, Delete 보관`}
      aria-pressed={isSelected}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      onKeyDown={handleKeyDown}
      onFocus={() => onSelect(item.id)}
      className="group absolute touch-none select-none outline-none cursor-grab active:cursor-grabbing"
      style={{
        left: `${anchor.left}%`,
        top: `${anchor.top}%`,
        width: `${(item.width / STAGE_W) * 100}%`,
        zIndex: isDragging ? 450 : depthOf(item, pos),
        transform: `translate(-50%, ${isRug ? '-50%' : '-100%'})`,
      }}
    >
      <div
        // 한정판 에디션은 같은 이미지에 색만 바꿈 — img의 그림자·선택 효과(filter)와 겹치지 않게 감싼 요소에 적용
        style={item.filter ? { filter: item.filter } : undefined}
        className={`transition-transform duration-150 ${isDragging ? 'scale-105 -translate-y-1' : ''} ${
          isSelected && !isDragging ? 'group-focus-visible:scale-105' : ''
        }`}
      >
        <img
          src={item.src}
          alt=""
          draggable={false}
          className={`w-full h-auto pointer-events-none transition-[filter,opacity] duration-300 ${shadow} ${
            pos.flip ? '-scale-x-100' : ''
          } ${isInvalid ? 'opacity-60 [filter:drop-shadow(0_0_10px_rgba(239,68,68,0.9))_saturate(0.6)]' : ''} ${
            isSelected && !isDragging && !isInvalid ? 'brightness-110' : ''
          }`}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      </div>
      <span className="absolute -top-7 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity bg-black/70 text-white text-xs font-bold px-2 py-1 rounded-md whitespace-nowrap pointer-events-none backdrop-blur-sm border border-white/20">
        {item.name}
      </span>
    </div>
  );
}
