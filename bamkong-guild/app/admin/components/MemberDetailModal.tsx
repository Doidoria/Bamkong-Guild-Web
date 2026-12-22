// app/admin/components/MemberDetailModal.tsx
'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ActionResult } from '@/app/lib/adminAction';
import type { GuildMember, MemberPatch } from '../types';
import { getPromotionInfo, RANK_META, RANKS, toKstDate, todayKST } from '../utils';
import { TargetLogs } from '../logs/LogList';
import AdminDialog, { useConfirm } from './AdminDialog';
import { BUTTON, FIELD } from './ui';

interface Props {
  member: GuildMember;
  onClose: () => void;
  onSave: (id: string, patch: MemberPatch) => Promise<ActionResult<GuildMember>>;
  onDelete: (id: string) => Promise<ActionResult<string>>;
}

export default function MemberDetailModal({ member, onClose, onSave, onDelete }: Props) {
  const [nickname, setNickname] = useState(member.nickname);
  const [rank, setRank] = useState(member.rank);
  const [discordId, setDiscordId] = useState(member.discord_id ?? '');
  const [reqDays, setReqDays] = useState(member.custom_req_days ? String(member.custom_req_days) : '');
  const [memo, setMemo] = useState(member.memo ?? '');
  const [onBreak, setOnBreak] = useState(member.is_on_break === true);
  const [breakEnd, setBreakEnd] = useState(toKstDate(member.break_end_date));
  const [blacklisted, setBlacklisted] = useState(member.is_blacklisted === true);
  const [reason, setReason] = useState(member.blacklist_reason ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { confirm, confirmDialog } = useConfirm();

  /** 바뀐 항목만 전송. 닉네임을 항상 보내면 저장할 때마다 중복 검사로 전체 길드원을 읽게 됨 */
  const patch = useMemo<MemberPatch>(() => {
    const out: MemberPatch = {};
    const days = reqDays === '' ? null : Number(reqDays);
    const nextBreakEnd = onBreak ? breakEnd : '';
    const nextReason = blacklisted ? reason : '';
    if (nickname.trim() !== member.nickname) out.nickname = nickname.trim();
    if (rank !== member.rank) {
      out.rank = rank;
      out.last_promoted_at = todayKST();
    }
    if (discordId.trim() !== (member.discord_id ?? '')) out.discord_id = discordId.trim();
    if (days !== (member.custom_req_days ?? null)) out.custom_req_days = days;
    if (memo !== (member.memo ?? '')) out.memo = memo;
    if (onBreak !== (member.is_on_break === true)) out.is_on_break = onBreak;
    if (nextBreakEnd !== toKstDate(member.break_end_date)) out.break_end_date = nextBreakEnd;
    if (blacklisted !== (member.is_blacklisted === true)) out.is_blacklisted = blacklisted;
    if (nextReason !== (member.blacklist_reason ?? '')) out.blacklist_reason = nextReason;
    return out;
  }, [member, nickname, rank, discordId, reqDays, memo, onBreak, breakEnd, blacklisted, reason]);

  const isDirty = Object.keys(patch).length > 0;

  const requestClose = async () => {
    if (isDirty && !(await confirm({ title: '저장하지 않고 닫을까요?', message: '바꾼 내용이 사라집니다.', confirmLabel: '닫기', danger: true }))) return;
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isDirty || saving) return;
    setSaving(true);
    setError('');
    const result = await onSave(member.id, patch);
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    toast.success(`${result.data.nickname}님의 정보를 저장했습니다.`);
    onClose();
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: `${member.nickname}님을 삭제할까요?`,
      message: '가입일, 메모, 경고 기록이 모두 사라지고 되돌릴 수 없습니다.\n제명 기록을 남기려면 삭제 대신 블랙리스트를 사용하세요.',
      confirmLabel: '영구 삭제',
      danger: true,
      keyword: '삭제',
    });
    if (!ok) return;
    setSaving(true);
    setError('');
    const result = await onDelete(member.id);
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    toast.success(`${member.nickname}님의 데이터를 삭제했습니다.`);
    onClose();
  };

  const defaultDays = getPromotionInfo(rank)?.reqDays;
  const label = 'block text-[13px] text-stone-300';

  return (
    <AdminDialog
      onClose={requestClose}
      locked={saving}
      title={member.nickname}
      description={`${toKstDate(member.joined_at) || '가입일 미상'} 가입 · 현재 ${member.rank}`}
      footer={
        <div className="space-y-3">
          {error && <p role="alert" className="text-sm text-rose-300 break-keep">{error}</p>}
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={handleDelete} disabled={saving} className={BUTTON.danger} aria-label="길드원 데이터 삭제">
              <Trash2 className="w-4 h-4" aria-hidden /> 삭제
            </button>
            <button type="submit" form="member-detail" disabled={!isDirty || saving} className={`${BUTTON.primary} flex-1`}>
              {saving ? '처리 중...' : isDirty ? '변경 내용 저장' : '변경 내용 없음'}
            </button>
          </div>
        </div>
      }
    >
      <form id="member-detail" onSubmit={handleSubmit} className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className={label}>
            테런 닉네임
            <input required maxLength={30} value={nickname} onChange={(e) => setNickname(e.target.value)} className={`${FIELD} mt-1.5`} />
          </label>
          <label className={label}>
            디스코드 ID
            <input inputMode="numeric" value={discordId} onChange={(e) => setDiscordId(e.target.value)} placeholder="17~20자리 숫자" className={`${FIELD} mt-1.5`} />
          </label>
          <label className={label}>
            등급
            <select value={rank} onChange={(e) => setRank(e.target.value as GuildMember['rank'])} className={`${FIELD} mt-1.5`}>
              {RANKS.map((r) => (
                <option key={r} value={r}>{RANK_META[r].emoji} {r}</option>
              ))}
            </select>
            {rank !== member.rank && <span className="mt-1.5 block text-xs text-amber-300 break-keep">저장하면 디스코드 역할도 함께 바뀝니다.</span>}
          </label>
          <label className={label}>
            등업 대기일
            <input
              type="number"
              min={1}
              max={3650}
              value={reqDays}
              onChange={(e) => setReqDays(e.target.value)}
              placeholder={defaultDays ? `기본 ${defaultDays}일` : '자동 등업 없음'}
              className={`${FIELD} mt-1.5`}
            />
          </label>
        </div>

        <label className={label}>
          관리 메모
          <textarea
            rows={3}
            maxLength={500}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="경고 사유나 특이사항을 날짜와 함께 적어 두세요"
            className={`${FIELD} mt-1.5 h-auto py-3 leading-relaxed resize-y`}
          />
        </label>

        <div className="border-t border-white/[0.08] divide-y divide-white/[0.08]">
          <div className="py-4">
            <label className="flex items-center justify-between gap-4 text-sm text-stone-200 cursor-pointer">
              휴식 중
              <input type="checkbox" checked={onBreak} onChange={(e) => setOnBreak(e.target.checked)} className="w-5 h-5 accent-amber-500" />
            </label>
            {onBreak && (
              <label className={`${label} mt-3`}>
                복귀 예정일
                <input type="date" value={breakEnd} onChange={(e) => setBreakEnd(e.target.value)} className={`${FIELD} mt-1.5`} />
              </label>
            )}
          </div>
          <div className="pt-4">
            <label className="flex items-center justify-between gap-4 text-sm text-rose-300 cursor-pointer">
              블랙리스트 (제명)
              <input type="checkbox" checked={blacklisted} onChange={(e) => setBlacklisted(e.target.checked)} className="w-5 h-5 accent-rose-500" />
            </label>
            {blacklisted && (
              <label className={`${label} mt-3`}>
                제명 사유
                <input maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={`${FIELD} mt-1.5`} />
              </label>
            )}
          </div>
        </div>
      </form>
      <TargetLogs targetId={member.id} />
      {confirmDialog}
    </AdminDialog>
  );
}
