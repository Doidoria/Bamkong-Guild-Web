// app/game/actions.ts
'use server';

import { getAdminSession } from '@/app/lib/auth';

/** 현재 로그인 유저가 관리자인지 (서버에서 판별) */
export async function getIsAdmin(): Promise<boolean> {
  return (await getAdminSession()) !== null;
}