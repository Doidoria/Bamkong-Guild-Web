// app/admin/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { ActionResult } from '@/app/lib/adminAction';
import type { GuildMember, NewMemberInput } from './types';
import { safeAction } from './safeAction';
import AdminShell from './components/AdminShell';
import AdminMemberForm from './components/AdminMemberForm';
import AdminMemberTable from './components/AdminMemberTable';
import { BUTTON, EmptyState, LoadingRows, PANEL, RefreshButton } from './components/ui';
import { addMember, changeWarning, deleteMember, listMembers, promoteMember, updateMember } from './actions';

export default function AdminDashboard() {
  /** null = 아직 불러오지 못함 (0명과 구분) */
  const [members, setMembers] = useState<GuildMember[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  const applyList = (result: ActionResult<GuildMember[]>) => {
    if (result.ok) setMembers(result.data);
    else toast.error(result.message);
    setLoading(false);
  };

  // 권한 검사는 app/admin/layout.tsx(서버)와 각 액션에서 처리
  useEffect(() => {
    let cancelled = false;
    safeAction(listMembers).then((result) => {
      if (!cancelled) applyList(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = async () => {
    setLoading(true);
    applyList(await safeAction(listMembers));
  };

  /** 서버가 돌려준 최신 문서로 해당 줄만 교체 (전체 재조회 없이 읽기 절약) */
  const applyMember = async (action: () => Promise<ActionResult<GuildMember>>) => {
    const result = await safeAction(action);
    if (result.ok) setMembers((prev) => prev?.map((m) => (m.id === result.data.id ? result.data : m)) ?? prev);
    return result;
  };

  const handleAdd = async (input: NewMemberInput) => {
    const result = await safeAction(() => addMember(input));
    if (result.ok) {
      setMembers((prev) => [result.data, ...(prev ?? [])]);
      toast.success(`${result.data.nickname}님을 등록했습니다.`);
    }
    return result;
  };

  const handleDelete = async (id: string) => {
    const result = await safeAction(() => deleteMember(id));
    if (result.ok) setMembers((prev) => prev?.filter((m) => m.id !== result.data) ?? prev);
    return result;
  };

  return (
    <AdminShell
      title="길드원 관리"
      description="등급을 바꾸면 디스코드 역할도 함께 바뀝니다."
      actions={
        <>
          <RefreshButton busy={loading} onClick={refresh} />
          <button type="button" onClick={() => setAdding(true)} disabled={!members} className={BUTTON.primary}>
            <UserPlus className="w-4 h-4" aria-hidden /> 길드원 등록
          </button>
        </>
      }
    >
      {members ? (
        <AdminMemberTable
          members={members}
          onPromote={(id) => applyMember(() => promoteMember(id))}
          onWarningChange={(id, delta) => applyMember(() => changeWarning(id, delta))}
          onUpdateMember={(id, patch) => applyMember(() => updateMember(id, patch))}
          onDeleteMember={handleDelete}
        />
      ) : (
        <div className={PANEL}>
          {loading ? <LoadingRows /> : (
            <EmptyState message="길드원 목록을 불러오지 못했습니다." action={<button type="button" onClick={refresh} className={BUTTON.primary}>다시 시도</button>} />
          )}
        </div>
      )}
      {adding && <AdminMemberForm onClose={() => setAdding(false)} onAddMember={handleAdd} />}
    </AdminShell>
  );
}
