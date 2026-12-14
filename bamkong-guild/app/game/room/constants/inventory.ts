// app/game/room/constants/inventory.ts

/**
 * floor: 바닥 가구 (서로 겹칠 수 없음)
 * rug:   바닥 깔개 (가구 아래에 깔림, 깔개끼리만 겹침 검사)
 * wall:  벽 장식 (왼쪽/오른쪽 벽에 붙음)
 */
export type RoomLayer = 'floor' | 'rug' | 'wall';

export interface InventoryItem {
  id: string;
  name: string;
  layer: RoomLayer;
  /** 차지하는 칸 수 [gx 방향, gy 방향]. 벽 장식은 [벽을 따라 차지하는 칸, 0] */
  size: readonly [number, number];
  /** 기본 배치 칸 (보관함에서 꺼낼 때 이 근처의 빈자리에 놓임) */
  defaultCell: readonly [number, number];
  /** 1920px 기준 방 화면에서의 이미지 가로 크기(px) — 화면 크기에 맞춰 비율로 늘고 줄어듦 */
  width: number;
  src: string;
  isLightSource?: boolean;
}

export const INVENTORY_ITEMS: InventoryItem[] = [
  {
    id: 'rug_01', name: '가을 낙엽 러그', layer: 'rug',
    size: [3, 2], defaultCell: [4, 5], width: 280,
    src: '/images/room/rug.png',
  },
  {
    id: 'bed_01', name: '도토리 침대', layer: 'floor',
    size: [2, 2], defaultCell: [6, 1], width: 230,
    src: '/images/room/bed.png',
  },
  {
    id: 'table_01', name: '테이블', layer: 'floor',
    size: [1, 1], defaultCell: [2, 6], width: 140,
    src: '/images/room/table.png',
  },
  {
    id: 'chair_01', name: '도토리 의자', layer: 'floor',
    size: [1, 1], defaultCell: [2, 7], width: 105,
    src: '/images/room/chair.png',
  },
  {
    id: 'window_01', name: '원형 창문', layer: 'wall',
    size: [2, 0], defaultCell: [0, 8], width: 100,
    src: '/images/room/window.png',
    isLightSource: true,
  },
  {
    id: 'closet_01', name: '참나무 옷장', layer: 'floor',
    size: [2, 1], defaultCell: [0, 8], width: 165,
    src: '/images/room/closet.png',
  },
  {
    id: 'camera_01', name: '카메라', layer: 'floor',
    size: [1, 1], defaultCell: [8, 7], width: 70,
    src: '/images/room/camera.png',
  },
  {
    id: 'doll_01', name: '다람쥐 인형', layer: 'floor',
    size: [1, 1], defaultCell: [3, 8], width: 90,
    src: '/images/room/doll.png',
  },
  {
    id: 'flowerpot_01', name: '화분', layer: 'floor',
    size: [1, 1], defaultCell: [9, 1], width: 85,
    src: '/images/room/flowerpot.png',
  },
  {
    id: 'trophy_01', name: '트로피', layer: 'floor',
    size: [1, 1], defaultCell: [1, 4], width: 95,
    src: '/images/room/trophy.png',
  },
  {
    id: 'album_01', name: '앨범', layer: 'floor',
    size: [1, 1], defaultCell: [6, 8], width: 100,
    src: '/images/room/album.png',
  },
];

export const findInventoryItem = (id: string): InventoryItem | undefined =>
  INVENTORY_ITEMS.find((item) => item.id === id);
