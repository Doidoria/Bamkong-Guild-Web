// app/admin/components/AdminDialog.tsx
'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { BUTTON, FIELD } from './ui';

interface AdminDialogProps {
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: string;
  /** 저장 중에는 닫기 막기 */
  locked?: boolean;
}

/**
 * 관리자 공통 대화상자. 열 때만 렌더할 것 ({open && <AdminDialog />}).
 * 브라우저 기본 <dialog>를 써서 포커스 가두기, 뒤 화면 비활성화, 겹침 순서를 직접 구현하지 않음.
 */
export default function AdminDialog({ onClose, title, description, children, footer, size = 'max-w-lg', locked }: AdminDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<Element | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    openerRef.current ??= document.activeElement;
    if (!dialog.open) dialog.showModal();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      const opener = openerRef.current;
      // 화면에서 제거된 뒤에 원래 버튼으로 포커스 복귀
      requestAnimationFrame(() => {
        if (!dialog.isConnected && opener instanceof HTMLElement && opener.isConnected) opener.focus();
      });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!locked) onClose();
      }}
      // ESC를 연달아 누르면 브라우저가 cancel을 건너뛰고 바로 닫는 경우 대비
      onClose={(e) => {
        if (e.target !== e.currentTarget) return;
        if (locked) ref.current?.showModal();
        else onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !locked) onClose();
      }}
      className={`m-auto p-0 w-[calc(100%-1.5rem)] ${size} max-h-[calc(100dvh-1.5rem)] overflow-hidden rounded-2xl bg-[#1a1613] border border-white/10 text-stone-200 light:bg-[#fffdf9] light:border-stone-900/10 light:text-stone-800 shadow-2xl backdrop:bg-black/70 open:animate-pop-in motion-reduce:open:animate-none`}
    >
      <div className="flex flex-col max-h-[calc(100dvh-1.75rem)]">
        <header className="shrink-0 flex items-start gap-3 px-5 sm:px-6 pt-5 pb-4">
          <div className="flex-1 min-w-0">
            <h2 id={titleId} className="text-lg sm:text-xl text-stone-50 light:text-stone-900 break-keep">{title}</h2>
            {description && <div className="mt-1 text-[13px] leading-relaxed text-stone-400 light:text-stone-600 break-keep whitespace-pre-line">{description}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={locked}
            aria-label="닫기"
            className="-mt-1.5 -mr-2 grid place-items-center w-11 h-11 rounded-xl text-stone-400 hover:text-stone-100 hover:bg-white/10 light:text-stone-500 light:hover:text-stone-900 light:hover:bg-stone-900/10 transition-colors disabled:opacity-40"
          >
            <X className="w-5 h-5" aria-hidden />
          </button>
        </header>
        {children && <div className="score-scroll flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pb-5">{children}</div>}
        {footer && <footer className="shrink-0 px-5 sm:px-6 py-4 border-t border-white/[0.08]">{footer}</footer>}
      </div>
    </dialog>
  );
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  /** 지정하면 이 글자를 똑같이 입력해야 실행 가능 (되돌릴 수 없는 작업용) */
  keyword?: string;
}

function ConfirmDialog({ options, onDone }: { options: ConfirmOptions; onDone: (ok: boolean) => void }) {
  const [typed, setTyped] = useState('');
  const { keyword } = options;
  const ready = !keyword || typed.trim() === keyword;

  return (
    <AdminDialog onClose={() => onDone(false)} title={options.title} description={options.message} size="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) onDone(true);
        }}
      >
        {keyword && (
          <label className="block mb-5 text-[13px] text-stone-300">
            계속하려면 <b className="text-rose-300">{keyword}</b>을(를) 입력하세요
            <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className={`${FIELD} mt-2`} />
          </label>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => onDone(false)} className={BUTTON.neutral}>취소</button>
          <button type="submit" autoFocus={!keyword && !options.danger} disabled={!ready} className={options.danger ? BUTTON.dangerSolid : BUTTON.primary}>
            {options.confirmLabel}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}

/** window.confirm 대체: const { confirm, confirmDialog } = useConfirm(); if (!(await confirm({...}))) return; */
export function useConfirm() {
  const [pending, setPending] = useState<{ options: ConfirmOptions; resolve: (ok: boolean) => void } | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ options, resolve })),
    [],
  );

  const confirmDialog = pending && (
    <ConfirmDialog
      options={pending.options}
      onDone={(ok) => {
        pending.resolve(ok);
        setPending(null);
      }}
    />
  );

  return { confirm, confirmDialog };
}
