// app/admin/components/AdminMemberForm.tsx
'use client';

import { useState, type FormEvent } from 'react';
import type { ActionResult } from '@/app/lib/adminAction';
import type { GuildMember, NewMemberInput } from '../types';
import { todayKST } from '../utils';
import AdminDialog from './AdminDialog';
import { BUTTON, FIELD } from './ui';

interface Props {
  onClose: () => void;
  onAddMember: (input: NewMemberInput) => Promise<ActionResult<GuildMember>>;
}

/** 길드원 직접 등록 (보통은 디스코드 봇이 자동 등록) */
export default function AdminMemberForm({ onClose, onAddMember }: Props) {
  const [nickname, setNickname] = useState('');
  const [joinedAt, setJoinedAt] = useState(todayKST);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nickname.trim() || submitting) return;
    setSubmitting(true);
    setError('');
    const result = await onAddMember({ nickname: nickname.trim(), joined_at: joinedAt });
    setSubmitting(false);
    if (result.ok) onClose();
    else setError(result.message); // 입력값은 그대로 유지
  };

  return (
    <AdminDialog
      onClose={onClose}
      locked={submitting}
      size="max-w-md"
      title="길드원 등록"
      description="새싹 등급으로 등록됩니다. 디스코드로 들어온 길드원은 봇이 자동으로 등록해요."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-[13px] text-stone-300">
          테런 닉네임
          <input autoFocus required maxLength={30} value={nickname} onChange={(e) => setNickname(e.target.value)} className={`${FIELD} mt-1.5`} />
        </label>
        <label className="block text-[13px] text-stone-300">
          가입일
          <input type="date" required value={joinedAt} onChange={(e) => setJoinedAt(e.target.value)} className={`${FIELD} mt-1.5`} />
        </label>
        {error && <p role="alert" className="text-sm text-rose-300 break-keep">{error}</p>}
        <button type="submit" disabled={submitting || !nickname.trim()} className={`${BUTTON.primary} w-full`}>
          {submitting ? '등록 중...' : '등록'}
        </button>
      </form>
    </AdminDialog>
  );
}
