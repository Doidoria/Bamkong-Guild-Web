// app/components/GameEnterButton.tsx
'use client';

import Link from 'next/link';
import { Lock, Sprout } from 'lucide-react';
import { signIn } from 'next-auth/react';

const BUTTON =
  'inline-flex items-center justify-center gap-2.5 h-14 px-7 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 text-stone-900 text-lg whitespace-nowrap shadow-[0_10px_30px_rgba(245,158,11,0.3),inset_0_1px_0_rgba(255,255,255,0.5)] hover:brightness-105 active:scale-[0.98] transition cursor-pointer';

/** 밤콩 게임 입장 버튼. 길드원 여부는 /game layout(서버)이 최종 판정하고, 아니면 메인으로 돌려보내 안내함 */
export default function GameEnterButton({ isAuthenticated }: { isAuthenticated: boolean }) {
  if (!isAuthenticated) {
    return (
      <button type="button" onClick={() => signIn('discord', { callbackUrl: '/game' })} className={BUTTON}>
        <Lock className="w-5 h-5" aria-hidden />
        디스코드 로그인 후 입장
      </button>
    );
  }

  // prefetch를 끄지 않으면 화면에 보이기만 해도 /game의 길드원 확인(Discord API)이 실행될 수 있음
  return (
    <Link href="/game" prefetch={false} className={BUTTON}>
      <Sprout className="w-5 h-5" aria-hidden />
      밤콩 온실 입장하기
    </Link>
  );
}
