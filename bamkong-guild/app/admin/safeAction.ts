// app/admin/safeAction.ts
import type { ActionResult } from '@/app/lib/adminAction';

/** Server Action 호출 공통: 네트워크 끊김·배포 교체 등으로 throw 되어도 { ok: false }로 통일 */
export async function safeAction<T>(action: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await action();
  } catch (error) {
    console.error('[admin]', error);
    return { ok: false, message: '서버와 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.' };
  }
}
