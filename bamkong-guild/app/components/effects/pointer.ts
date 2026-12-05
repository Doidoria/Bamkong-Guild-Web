// app/components/effects/pointer.ts

/**
 * 마우스 기반 효과(Tilt, Magnetic)를 켜도 되는 환경인지 확인.
 * 터치 기기이거나 '동작 줄이기'가 켜져 있으면 false → 계산 자체를 하지 않음
 */
export function canUseHoverEffects(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}
