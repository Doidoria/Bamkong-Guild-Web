// app/admin/game/GameUserDialog.tsx
'use client';

import { useState, type ReactNode } from 'react';
import type { ActionResult } from '@/app/lib/adminAction';
import { toast } from 'sonner';
import { safeAction } from '../safeAction';
import AdminDialog, { useConfirm } from '../components/AdminDialog';
import { BUTTON, FIELD } from '../components/ui';
import { TargetLogs } from '../logs/LogList';
import {
  deleteGameUser, fillGameUserAp, giveGameUserPoints, hardResetGameUser, resetGameUserMinigames, resetGameUserScorePlays,
  setGameUserLevel, setVoucherPaid,
} from './actions';
import {
  displayName, EVOLUTION_LEVEL, MAX_LEVEL, MIN_LEVEL, maxApFor, VOUCHER_LEVELS,
  type BamkongUser, type GameUserPatch, type VoucherLevel,
} from './types';

interface Props {
  user: BamkongUser;
  onClose: () => void;
  onPatch: (userId: string, patch: GameUserPatch) => void;
  onDeleted: (userId: string) => void;
}

function ActionRow({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="py-3.5 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm text-stone-100">{title}</p>
        <p className="mt-0.5 text-xs text-stone-400 break-keep">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** 유저 한 명에 대한 관리 작업 모음. 아이콘만 있던 버튼 대신 무엇이 바뀌는지 글로 보여줌 */
export default function GameUserDialog({ user, onClose, onPatch, onDeleted }: Props) {
  const name = displayName(user);
  const maxAp = maxApFor(user.level);
  const [level, setLevel] = useState(String(user.level));
  const [points, setPoints] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  const nextLevel = Number(level);
  const isLevelValid = level.trim() !== '' && Number.isInteger(nextLevel) && nextLevel >= MIN_LEVEL && nextLevel <= MAX_LEVEL;
  const losesEvolution = isLevelValid && user.level >= EVOLUTION_LEVEL && nextLevel < EVOLUTION_LEVEL;

  /** 대화상자가 열려 있는 동안엔 토스트가 뒤에 가려지므로 결과를 안쪽에 표시 */
  async function run<T>(action: () => Promise<ActionResult<T>>, done: string): Promise<T | null> {
    setBusy(true);
    setMessage(null);
    const result = await safeAction(action);
    setBusy(false);
    setMessage(result.ok ? { ok: true, text: done } : { ok: false, text: result.message });
    return result.ok ? result.data : null;
  }

  const patchWith = async (action: () => Promise<ActionResult<GameUserPatch>>, done: string) => {
    const patch = await run(action, done);
    if (patch) onPatch(user.id, patch);
    return patch;
  };

  const handleLevel = async () => {
    if (!isLevelValid || nextLevel === user.level) return;
    if (losesEvolution) {
      const ok = await confirm({
        title: `Lv.${nextLevel}(으)로 내릴까요?`,
        message: `Lv.${EVOLUTION_LEVEL}보다 낮아지면 최종 진화와 장착한 외형도 함께 초기화됩니다.`,
        confirmLabel: '레벨 변경',
        danger: true,
      });
      if (!ok) return;
    }
    await patchWith(() => setGameUserLevel(user.id, nextLevel), `Lv.${nextLevel}(으)로 변경했습니다.`);
  };

  const amount = Number(points);
  const isAmountValid = points.trim() !== '' && Number.isInteger(amount) && amount >= 1 && amount <= 100_000;

  const handlePoints = async () => {
    if (!isAmountValid) return;
    const label = `${amount.toLocaleString('ko-KR')}P`;
    const ok = await confirm({ title: `${name}님에게 ${label}를 줄까요?`, message: '지급한 포인트는 여기서 다시 회수할 수 없습니다.', confirmLabel: '지급' });
    if (!ok) return;
    const total = await run(() => giveGameUserPoints(user.id, amount), `${label}를 지급했습니다.`);
    if (total === null) return;
    onPatch(user.id, { gamePoints: total });
    setPoints('');
  };

  const handleVoucher = async (lv: VoucherLevel, paid: boolean) => {
    if (!paid) {
      const ok = await confirm({
        title: `Lv.${lv} 상품권을 미지급으로 되돌릴까요?`,
        message: '실수로 표시했을 때만 사용하세요. 되돌린 사실도 작업 기록에 남습니다.',
        confirmLabel: '미지급으로 되돌리기',
        danger: true,
      });
      if (!ok) return;
    }
    const vouchers = await run(() => setVoucherPaid(user.id, lv, paid), paid ? `Lv.${lv} 상품권을 지급함으로 표시했습니다.` : `Lv.${lv} 상품권을 미지급으로 되돌렸습니다.`);
    if (vouchers) onPatch(user.id, { vouchers });
  };

  const handleHardReset = async () => {
    const ok = await confirm({
      title: `${name}님의 게임을 처음으로 되돌릴까요?`,
      message: '레벨, 포인트, 아이템, 방 꾸미기가 모두 사라지고 되돌릴 수 없습니다.\n초월 보상은 다시 받을 수 있고, 상품권 지급 기록은 그대로 남습니다.',
      confirmLabel: '처음으로 되돌리기',
      danger: true,
      keyword: '초기화',
    });
    if (!ok) return;
    const patch = await patchWith(() => hardResetGameUser(user.id), '처음 상태로 되돌렸습니다.');
    if (patch?.level) setLevel(String(patch.level));
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: `${name}님의 게임 데이터를 삭제할까요?`,
      message: '목록과 랭킹에서도 사라지고 복구할 수 없습니다. 다시 접속하면 새 유저로 시작합니다.',
      confirmLabel: '영구 삭제',
      danger: true,
      keyword: '삭제',
    });
    if (!ok) return;
    if ((await run(() => deleteGameUser(user.id), '')) === null) return;
    toast.success(`${name}님의 게임 데이터를 삭제했습니다.`);
    onDeleted(user.id);
  };

  return (
    <AdminDialog
      onClose={onClose}
      locked={busy}
      title={name}
      description={`Lv.${user.level} · 행동력 ${user.ap}/${maxAp} · ${user.gamePoints.toLocaleString('ko-KR')}P`}
      footer={message ? <p role="status" className={`text-sm break-keep ${message.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{message.text}</p> : undefined}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleLevel();
        }}
      >
        <label htmlFor="user-level" className="block text-[13px] text-stone-300">레벨 ({MIN_LEVEL}~{MAX_LEVEL})</label>
        <div className="mt-1.5 flex gap-2.5">
          <input id="user-level" type="number" inputMode="numeric" min={MIN_LEVEL} max={MAX_LEVEL} value={level} onChange={(e) => setLevel(e.target.value)} className={FIELD} />
          <button type="submit" disabled={busy || !isLevelValid || nextLevel === user.level} className={BUTTON.primary}>변경</button>
        </div>
        {losesEvolution && <p className="mt-2 text-xs text-amber-300 break-keep">Lv.{EVOLUTION_LEVEL}보다 낮추면 최종 진화도 초기화됩니다.</p>}
      </form>

      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          handlePoints();
        }}
      >
        <label htmlFor="user-points" className="block text-[13px] text-stone-300">포인트 지급 (한 번에 최대 100,000P)</label>
        <div className="mt-1.5 flex gap-2.5">
          <input id="user-points" type="number" inputMode="numeric" min={1} max={100000} value={points} onChange={(e) => setPoints(e.target.value)} placeholder="예: 1000" className={FIELD} />
          <button type="submit" disabled={busy || !isAmountValid} className={BUTTON.primary}>지급</button>
        </div>
      </form>

      <div className="mt-5 border-t border-white/[0.08] divide-y divide-white/[0.08]">
        {VOUCHER_LEVELS.map((lv) => {
          const paid = user.vouchers[lv];
          const reached = user.level >= lv;
          return (
            <ActionRow
              key={lv}
              title={`Lv.${lv} 상품권`}
              description={paid ? `${new Date(paid.at).toLocaleDateString('ko-KR')} 지급함 · ${paid.by}` : reached ? '아직 지급하지 않았습니다' : '레벨 달성 전'}
            >
              {paid ? (
                <button type="button" disabled={busy} onClick={() => handleVoucher(lv, false)} className={BUTTON.neutral}>되돌리기</button>
              ) : (
                <button type="button" disabled={busy || !reached} onClick={() => handleVoucher(lv, true)} className={reached ? BUTTON.primary : BUTTON.neutral}>지급함으로 표시</button>
              )}
            </ActionRow>
          );
        })}
        <ActionRow title="행동력 가득 채우기" description={`최대 ${maxAp}까지 채웁니다`}>
          <button type="button" disabled={busy || user.ap >= maxAp} onClick={() => patchWith(() => fillGameUserAp(user.id), '행동력을 가득 채웠습니다.')} className={BUTTON.neutral}>채우기</button>
        </ActionRow>
        <ActionRow title="충전소 다시 참여" description="오늘 한 룰렛·주사위·카드 기록을 지웁니다">
          <button type="button" disabled={busy} onClick={() => patchWith(() => resetGameUserMinigames(user.id), '충전소 참여 기록을 초기화했습니다.')} className={BUTTON.neutral}>초기화</button>
        </ActionRow>
        <ActionRow title="오락실 도전 횟수" description="점수 게임 전체의 오늘 도전 횟수를 되돌립니다">
          <button type="button" disabled={busy} onClick={() => patchWith(() => resetGameUserScorePlays(user.id), '오락실 도전 횟수를 초기화했습니다.')} className={BUTTON.neutral}>초기화</button>
        </ActionRow>
      </div>

      <div className="mt-2 pt-4 border-t border-rose-400/30">
        <p className="text-[13px] text-rose-300">되돌릴 수 없는 작업</p>
        <div className="mt-2.5 grid sm:grid-cols-2 gap-2.5">
          <button type="button" disabled={busy} onClick={handleHardReset} className={BUTTON.danger}>처음으로 되돌리기</button>
          <button type="button" disabled={busy} onClick={handleDelete} className={BUTTON.danger}>데이터 삭제</button>
        </div>
      </div>
      <TargetLogs targetId={user.id} />
      {confirmDialog}
    </AdminDialog>
  );
}
