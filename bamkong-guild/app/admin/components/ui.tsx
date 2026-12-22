// app/admin/components/ui.tsx
'use client';

import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search, type LucideIcon } from 'lucide-react';

export const PANEL = 'bg-[#1a1613] border border-white/[0.08] light:bg-[#fffdf9] light:border-stone-900/10 rounded-2xl';

export const FIELD =
  'w-full h-11 px-3.5 rounded-xl bg-[#0f0d0b] border border-white/10 text-sm text-stone-100 placeholder-stone-500 [color-scheme:dark] light:bg-white light:border-stone-300 light:text-stone-900 light:hover:border-stone-400 light:focus:border-amber-600 light:[color-scheme:light] transition-colors hover:border-white/20 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/25 disabled:opacity-50';

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl text-sm whitespace-nowrap border transition-colors touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 disabled:opacity-45 disabled:cursor-not-allowed';

export const BUTTON = {
  primary: `${BUTTON_BASE} bg-amber-500 border-amber-500 text-[#231503] enabled:hover:bg-amber-400`,
  neutral: `${BUTTON_BASE} bg-white/[0.05] border-white/10 text-stone-200 enabled:hover:bg-white/10 light:bg-white light:border-stone-300 light:text-stone-700 light:enabled:hover:bg-stone-100`,
  danger: `${BUTTON_BASE} bg-rose-500/10 border-rose-400/30 text-rose-300 enabled:hover:bg-rose-500/20 light:bg-rose-50 light:border-rose-200 light:text-rose-700 light:enabled:hover:bg-rose-100`,
  dangerSolid: `${BUTTON_BASE} bg-rose-600 border-rose-600 text-white enabled:hover:bg-rose-500`,
} as const;

/** 필터를 겸하는 통계 타일. 숫자와 목록이 항상 같은 기준을 쓰게 하려고 하나로 합침 */
export function StatFilter({
  label, value, hint, Icon, tone, active, onClick,
}: {
  label: string; value: number; hint?: string; Icon: LucideIcon; tone: string; active: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`text-left rounded-2xl border p-3.5 sm:p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
        active ? 'bg-amber-500/10 border-amber-500/70' : 'bg-[#1a1613] border-white/[0.08] hover:border-white/20'
      }`}
    >
      <span className="flex items-center gap-1.5 text-xs sm:text-[13px] text-stone-300">
        <Icon className={`w-4 h-4 shrink-0 ${tone}`} aria-hidden />
        <span className="truncate">{label}</span>
      </span>
      <span className="mt-1.5 flex items-baseline gap-1.5">
        <span className="text-2xl sm:text-[1.75rem] leading-none text-stone-50 tabular-nums">{value}</span>
        <span className="text-xs text-stone-400">명</span>
      </span>
      {hint && <span className="mt-1.5 block text-xs text-stone-400">{hint}</span>}
    </button>
  );
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`${FIELD} pl-10`}
      />
    </div>
  );
}

export function RefreshButton({ busy, disabled, onClick }: { busy: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={busy || disabled} aria-label="새로고침" className={`${BUTTON.neutral} max-sm:px-3`}>
      <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} aria-hidden />
      <span className="hidden sm:inline">새로고침</span>
    </button>
  );
}

export function LoadingRows({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" aria-label="불러오는 중" className="p-4 space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-14 rounded-xl bg-white/[0.04] light:bg-stone-900/[0.06] animate-pulse motion-reduce:animate-none" />
      ))}
    </div>
  );
}

export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="px-6 py-16 flex flex-col items-center gap-4 text-center text-sm text-stone-400 light:text-stone-600 break-keep">
      <p>{message}</p>
      {action}
    </div>
  );
}

export function Pager({
  page, totalPages, total, pageSize, onChange,
}: { page: number; totalPages: number; total: number; pageSize: number; onChange: (page: number) => void }) {
  if (total === 0) return null;
  // 현재 페이지 주변 최대 5개 번호 (인원이 늘어도 줄이 넘치지 않게)
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  const pages = Array.from({ length: Math.min(5, totalPages) }, (_, i) => start + i);
  const cell = 'grid place-items-center min-w-10 h-10 px-2 rounded-lg text-sm tabular-nums transition-colors disabled:opacity-35';

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-white/[0.08]">
      <p className="text-xs text-stone-400 tabular-nums">
        {total}명 중 {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)}명
      </p>
      {totalPages > 1 && (
        <nav aria-label="페이지" className="flex items-center gap-1">
          <button type="button" aria-label="이전 페이지" disabled={page <= 1} onClick={() => onChange(page - 1)} className={`${cell} text-stone-300 enabled:hover:bg-white/10`}>
            <ChevronLeft className="w-4 h-4" aria-hidden />
          </button>
          {pages.map((p) => (
            <button
              key={p}
              type="button"
              aria-current={p === page ? 'page' : undefined}
              onClick={() => onChange(p)}
              className={`${cell} ${p === page ? 'bg-amber-500 text-[#231503]' : 'text-stone-300 hover:bg-white/10'}`}
            >
              {p}
            </button>
          ))}
          <button type="button" aria-label="다음 페이지" disabled={page >= totalPages} onClick={() => onChange(page + 1)} className={`${cell} text-stone-300 enabled:hover:bg-white/10`}>
            <ChevronRight className="w-4 h-4" aria-hidden />
          </button>
        </nav>
      )}
    </div>
  );
}
