import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    qualities: [75, 80, 85],
  },
  async redirects() {
    return [
      // 미니게임(행동력 충전소)을 /game 아래로 이동 → 예전 주소·북마크 호환
      { source: '/minigames', destination: '/game/minigames', permanent: true },
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '4mb',
    },
  },
};

export default nextConfig;
