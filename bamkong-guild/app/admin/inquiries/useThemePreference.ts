// app/admin/inquiries/useThemePreference.ts
'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type { AdminTheme } from '../components/AdminShell';

const STORAGE_KEY = 'bamkong:admin-inquiries-theme';
const CHANGE_EVENT = 'bamkong:admin-inquiries-theme-change';

/** 저장소를 못 쓰는 환경(시크릿 모드 등)에서도 이번 방문 동안은 전환되도록 값을 메모리에도 보관 */
let memory: AdminTheme | null = null;

function read(): AdminTheme {
  if (memory) return memory;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function subscribe(notify: () => void) {
  window.addEventListener(CHANGE_EVENT, notify);
  return () => window.removeEventListener(CHANGE_EVENT, notify);
}

/** 문의함 화면 테마. 이 브라우저에만 저장되고 기본값은 다른 관리자 페이지와 같은 어두운 화면 */
export function useThemePreference(): [AdminTheme, (next: AdminTheme) => void] {
  const theme = useSyncExternalStore<AdminTheme>(subscribe, read, () => 'dark');

  const setTheme = useCallback((next: AdminTheme) => {
    memory = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* 저장 불가 환경은 무시 */
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return [theme, setTheme];
}
