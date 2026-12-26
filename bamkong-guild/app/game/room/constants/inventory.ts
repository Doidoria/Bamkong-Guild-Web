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
  /** 같은 이미지에 색만 바꾼 에디션 (CSS filter) */
  filter?: string;
  /** 초월 보상 한정판: 랜덤 박스·첫 방문 선물에서 나오지 않음 */
  exclusive?: boolean;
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

  // ───── 랜덤 박스 추가 가구 (Lv.300 확장) ─────
  {
    id: 'bookshelf_01', name: '통나무 책장', layer: 'floor',
    size: [1, 2], defaultCell: [0, 1], width: 145,
    src: '/images/room/bookshelf.png',
  },
  {
    id: 'sofa_01', name: '낙엽 소파', layer: 'floor',
    size: [1, 2], defaultCell: [4, 3], width: 190,
    src: '/images/room/sofa.png',
  },
  {
    id: 'piano_01', name: '숲속 피아노', layer: 'floor',
    size: [2, 2], defaultCell: [1, 7], width: 195,
    src: '/images/room/piano.png',
  },
  {
    id: 'lamp_01', name: '버섯 스탠드', layer: 'floor',
    size: [1, 1], defaultCell: [0, 0], width: 85,
    src: '/images/room/lamp.png',
    isLightSource: true,
  },
  {
    id: 'gramophone_01', name: '축음기', layer: 'floor',
    size: [1, 1], defaultCell: [5, 0], width: 100,
    src: '/images/room/gramophone.png',
  },
  {
    id: 'telescope_01', name: '별 관측 망원경', layer: 'floor',
    size: [1, 1], defaultCell: [8, 2], width: 110,
    src: '/images/room/telescope.png',
  },
  {
    id: 'stove_01', name: '낙엽 난로', layer: 'floor',
    size: [1, 1], defaultCell: [3, 0], width: 125,
    src: '/images/room/stove.png',
    isLightSource: true,
  },
  {
    id: 'basket_01', name: '도토리 바구니', layer: 'floor',
    size: [1, 1], defaultCell: [7, 6], width: 90,
    src: '/images/room/basket.png',
  },
  {
    id: 'clock_01', name: '뻐꾸기시계', layer: 'wall',
    size: [1, 0], defaultCell: [0, 2], width: 66,
    src: '/images/room/clock.png',
  },
  {
    id: 'rug_02', name: '도토리 러그', layer: 'rug',
    size: [2, 3], defaultCell: [5, 4], width: 260,
    src: '/images/room/rug-acorn.png',
  },

  // ───── 초월 보상 한정판 (Lv.230 벚꽃 / Lv.280 밤하늘) — 기존 이미지에 색만 바꿈 ─────
  {
    id: 'bed_sakura', name: '벚꽃 침대', layer: 'floor',
    size: [2, 2], defaultCell: [3, 1], width: 230,
    src: '/images/room/bed.png', filter: 'hue-rotate(-40deg) saturate(1.25) brightness(1.08)', exclusive: true,
  },
  {
    id: 'rug_sakura', name: '벚꽃 러그', layer: 'rug',
    size: [3, 2], defaultCell: [5, 2], width: 280,
    src: '/images/room/rug.png', filter: 'hue-rotate(-60deg) saturate(1.3) brightness(1.12)', exclusive: true,
  },
  {
    id: 'closet_sakura', name: '벚꽃 옷장', layer: 'floor',
    size: [2, 1], defaultCell: [7, 8], width: 165,
    src: '/images/room/closet.png', filter: 'hue-rotate(-40deg) saturate(1.2) brightness(1.1)', exclusive: true,
  },
  {
    id: 'bed_night', name: '밤하늘 침대', layer: 'floor',
    size: [2, 2], defaultCell: [3, 3], width: 230,
    src: '/images/room/bed.png', filter: 'hue-rotate(190deg) saturate(1.1) brightness(0.95)', exclusive: true,
    isLightSource: true,
  },
  {
    id: 'rug_night', name: '밤하늘 러그', layer: 'rug',
    size: [3, 2], defaultCell: [5, 7], width: 280,
    src: '/images/room/rug.png', filter: 'hue-rotate(200deg) saturate(1.2) brightness(0.9)', exclusive: true,
  },
  {
    id: 'chair_night', name: '밤하늘 의자', layer: 'floor',
    size: [1, 1], defaultCell: [8, 4], width: 105,
    src: '/images/room/chair.png', filter: 'hue-rotate(190deg) saturate(1.15)', exclusive: true,
  },
];

export const findInventoryItem = (id: string): InventoryItem | undefined =>
  INVENTORY_ITEMS.find((item) => item.id === id);
