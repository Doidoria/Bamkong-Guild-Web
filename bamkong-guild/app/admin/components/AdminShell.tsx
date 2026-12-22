// app/admin/components/AdminShell.tsx
'use client';

import type { MouseEvent, ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Gamepad2, History, Home, MessageSquare, Trophy, Users, type LucideIcon } from 'lucide-react';
import { useConfirm } from './AdminDialog';

const NAV: readonly { href: string; label: string; Icon: LucideIcon }[] = [
  { href: '/admin', label: '길드원', Icon: Users },
  { href: '/admin/game', label: '게임', Icon: Gamepad2 },
  { href: '/admin/event', label: '이벤트', Icon: Trophy },
  { href: '/admin/inquiries', label: '문의함', Icon: MessageSquare },
  { href: '/admin/logs', label: '기록', Icon: History },
];

interface AdminShellProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  /** 큰 화면에서 한 화면에 고정하고 안쪽 목록만 스크롤 (이벤트 점수판) */
  fitScreen?: boolean;
  /** 저장하지 않은 내용이 있을 때 다른 메뉴로 나가기 전에 물어볼 문구 */
  leaveWarning?: string | null;
  /** light는 `light:` 스타일이 준비된 페이지(문의함)에서만 사용 */
  theme?: AdminTheme;
}

export type AdminTheme = 'dark' | 'light';

/** 관리자 페이지 공통 레이아웃 ("밤의 온실" 톤 + 메뉴 이동) */
export default function AdminShell({ title, description, actions, children, fitScreen, leaveWarning, theme = 'dark' }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();

  const guard = (href: string) => async (e: MouseEvent) => {
    // 새 탭 열기는 현재 화면이 그대로 남으므로 막지 않음
    if (!leaveWarning || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (await confirm({ title: '저장하지 않고 나갈까요?', message: leaveWarning, confirmLabel: '나가기', danger: true })) {
      router.push(href);
    }
  };

  return (
    <div data-theme={theme} className={`min-h-dvh flex flex-col bg-[#0f0d0b] text-stone-200 light:bg-[#f6f1e8] light:text-stone-800 selection:bg-amber-500 selection:text-white ${fitScreen ? 'lg:h-dvh lg:overflow-hidden' : ''}`}>
      <header className="sticky top-0 z-40 shrink-0 bg-[#0f0d0b]/95 border-b border-white/[0.08] light:bg-[#fffdf9]/95 light:border-stone-900/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center md:h-16 md:flex-nowrap md:gap-8">
          <p className="flex-1 md:flex-none h-13 flex items-center gap-2 text-lg text-stone-50 light:text-stone-900">
            <span aria-hidden>🌰</span> 밤콩 관리자
          </p>
          <nav aria-label="관리자 메뉴" className="order-last md:order-none w-full md:w-auto md:flex-1 grid grid-cols-5 md:flex md:h-full">
            {NAV.map(({ href, label, Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={active ? undefined : guard(href)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center justify-center gap-1.5 h-11 md:h-full md:px-4 text-sm border-b-2 transition-colors ${
                    active ? 'border-amber-500 text-amber-300 light:text-amber-800' : 'border-transparent text-stone-400 hover:text-stone-100 light:text-stone-600 light:hover:text-stone-900'
                  }`}
                >
                  <Icon className="hidden sm:block w-4 h-4 shrink-0" aria-hidden />
                  {label}
                </Link>
              );
            })}
          </nav>
          <Link
            href="/"
            onClick={guard('/')}
            className="inline-flex items-center gap-1.5 h-11 px-2 -mr-2 text-sm text-stone-400 hover:text-stone-100 light:text-stone-600 light:hover:text-stone-900 transition-colors"
          >
            <Home className="w-4 h-4" aria-hidden /> 메인
          </Link>
        </div>
      </header>

      <main className={`w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex-1 flex flex-col gap-5 ${fitScreen ? 'min-h-0 lg:py-5 lg:gap-4' : ''}`}>
        <div className="shrink-0 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl text-stone-50 light:text-stone-900 break-keep">{title}</h1>
            {description && <div className="mt-1 text-[13px] sm:text-sm text-stone-400 light:text-stone-600 break-keep">{description}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {children}
      </main>
      {confirmDialog}
    </div>
  );
}
