// app/admin/layout.tsx
import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getAdminSession } from '@/app/lib/auth';

// 요청마다 세션을 확인해야 하므로 정적 생성하지 않음
export const dynamic = 'force-dynamic';

/** 2차 관리자 확인 (1차: proxy.ts, 최종: 각 Server Action의 runAdminAction) */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await getAdminSession();
  if (!admin) redirect('/');
  return <>{children}</>;
}