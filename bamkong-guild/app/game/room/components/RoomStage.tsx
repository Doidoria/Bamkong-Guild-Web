// app/game/room/components/RoomStage.tsx
'use client';

import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { STAGE_H, STAGE_W } from '../roomGrid';

/** 화면에 꼭 보여야 하는 영역 (바닥 + 가구가 올라오는 높이, 스테이지 대비 비율) */
const FOCUS = { x0: 0.12, x1: 0.86, y0: 0.28, y1: 0.98 };
/** 세로 모바일에서 너무 작아지지 않게 하는 최소 배율 → 넘치는 가로는 스크롤 */
const MIN_SCALE = 0.6;

interface Layout {
  width: number;
  height: number;
  left: number;
  top: number;
  scrollLeft: number;
}

function computeLayout(vw: number, vh: number): Layout {
  const cover = Math.max(vw / STAGE_W, vh / STAGE_H);
  const fit = Math.min(vw / ((FOCUS.x1 - FOCUS.x0) * STAGE_W), vh / ((FOCUS.y1 - FOCUS.y0) * STAGE_H));
  const scale = Math.min(cover, Math.max(fit, MIN_SCALE));
  const width = STAGE_W * scale;
  const height = STAGE_H * scale;
  const focusX = ((FOCUS.x0 + FOCUS.x1) / 2) * width;
  const focusY = ((FOCUS.y0 + FOCUS.y1) / 2) * height;
  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

  return {
    width,
    height,
    left: width <= vw ? (vw - width) / 2 : 0,
    top: height <= vh ? (vh - height) / 2 : clamp(vh / 2 - focusY, vh - height, 0),
    scrollLeft: width > vw ? clamp(focusX - vw / 2, 0, width - vw) : 0,
  };
}

interface RoomStageProps {
  /** 스테이지(1920x1080 비율) 요소 — 포인터 좌표 변환에 사용 */
  stageRef: RefObject<HTMLDivElement | null>;
  isNight: boolean;
  children: ReactNode;
}

/**
 * 배경 이미지와 가구가 항상 같은 비율로 맞물리도록 16:9 스테이지를 만들고 화면에 맞춤.
 * 남는 공간은 흐린 배경으로 채우고, 세로 모바일에서는 가로 스크롤로 방을 둘러봄.
 */
export default function RoomStage({ stageRef, isNight, children }: RoomStageProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const lastWidth = useRef(0);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const update = () => {
      const next = computeLayout(el.clientWidth, el.clientHeight);
      setLayout(next);
      // 스테이지 크기가 바뀔 때만 스크롤 위치를 방 가운데로 (사용자가 옮긴 스크롤은 유지)
      if (Math.abs(next.width - lastWidth.current) > 1) {
        lastWidth.current = next.width;
        requestAnimationFrame(() => {
          el.scrollLeft = next.scrollLeft;
        });
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#1f150c]">
      {/* 남는 공간용 흐린 배경 */}
      <img
        src="/images/room/isometric-room-bg.jpg"
        alt=""
        aria-hidden
        className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl brightness-[0.45] pointer-events-none"
      />
      <div
        className={`absolute inset-0 bg-indigo-950/60 mix-blend-multiply pointer-events-none transition-opacity duration-1000 ${
          isNight ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        ref={viewportRef}
        className="absolute inset-0 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {layout && (
          <div className="relative h-full" style={{ width: Math.max(layout.width, 1) + layout.left * 2 }}>
            <div
              ref={stageRef}
              className="absolute"
              style={{ left: layout.left, top: layout.top, width: layout.width, height: layout.height }}
            >
              {children}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
