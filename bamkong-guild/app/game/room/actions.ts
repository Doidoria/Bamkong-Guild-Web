// app/game/room/actions.ts
'use server';

import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getGuildMemberSession } from '@/app/lib/auth';
import { escapeDiscordMarkdown } from '@/app/lib/discordWebhook';
import { getAdminDb } from '@/app/lib/firebaseAdmin';
import { SHARE_COOLDOWN_MINUTES } from './constants/share';

export interface ShareRoomResult {
  ok: boolean;
  message: string;
}

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const COOLDOWN_MS = SHARE_COOLDOWN_MINUTES * 60 * 1000;

function roomRef(discordId: string) {
  return getAdminDb().collection('bamkong_rooms').doc(discordId);
}

type ShareSlot = { ok: true; at: Timestamp } | { ok: false; waitMs: number };

/** 전송 전에 자리를 먼저 잡음: 버튼 연타나 여러 탭에서 동시에 눌러도 트랜잭션으로 한 번만 통과 */
async function reserveShare(discordId: string): Promise<ShareSlot> {
  const ref = roomRef(discordId);
  return getAdminDb().runTransaction<ShareSlot>(async (tx) => {
    const last: unknown = (await tx.get(ref)).get('lastSharedAt');
    const now = Timestamp.now();
    if (last instanceof Timestamp) {
      const waitMs = last.toMillis() + COOLDOWN_MS - now.toMillis();
      if (waitMs > 0) return { ok: false, waitMs };
    }
    tx.set(ref, { lastSharedAt: now }, { merge: true });
    return { ok: true, at: now };
  });
}

/** 전송 실패 시 쿨다운 해제. 그 사이 새로 잡힌 자리는 건드리지 않음 */
async function releaseShare(discordId: string, at: Timestamp): Promise<void> {
  const ref = roomRef(discordId);
  try {
    await getAdminDb().runTransaction(async (tx) => {
      const last: unknown = (await tx.get(ref)).get('lastSharedAt');
      if (last instanceof Timestamp && last.isEqual(at)) tx.update(ref, { lastSharedAt: FieldValue.delete() });
    });
  } catch (error) {
    console.error('자랑하기 쿨다운 해제 실패:', error);
  }
}

export async function shareRoomToDiscord(formData: FormData): Promise<ShareRoomResult> {
  // 1) 서버에서 세션 검증
  const member = await getGuildMemberSession();
  if (!member) return { ok: false, message: '밤콩 길드원만 자랑할 수 있어요! 🌰' };

  const webhookUrl = process.env.ROOM_WEBHOOK_URL;
  if (!webhookUrl) {
    console.error('ROOM_WEBHOOK_URL 환경변수가 없습니다.');
    return { ok: false, message: '서버 설정 오류입니다. 관리자에게 문의해 주세요.' };
  }

  // 2) 파일 검증
  const file = formData.get('file');
  if (!(file instanceof Blob) || file.type !== 'image/jpeg') {
    return { ok: false, message: '이미지 파일이 올바르지 않습니다.' };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, message: '이미지 용량이 너무 큽니다.' };
  }

  // 3) 쿨다운 검사 (파일 검증을 통과한 요청만 소모)
  let slot: ShareSlot;
  try {
    slot = await reserveShare(member.discordId);
  } catch (error) {
    console.error('자랑하기 쿨다운 확인 실패:', error);
    return { ok: false, message: '처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' };
  }
  if (!slot.ok) {
    return { ok: false, message: `방금 자랑했어요! ${Math.ceil(slot.waitMs / 60_000)}분 뒤에 다시 자랑할 수 있어요. 🌰` };
  }

  // 4) 닉네임은 클라이언트 값이 아닌 세션 값 사용 (사칭 방지)
  const displayName = escapeDiscordMarkdown(member.nickname || '밤콩');

  const payload = {
    allowed_mentions: { parse: [] }, // 닉네임에 @everyone 등이 있어도 멘션 차단
    embeds: [
      {
        title: '🌰 밤콩이 방 자랑하기!',
        description: `**${displayName}**님이 정성스럽게 꾸민 방이에요!\n어떤가요? 너무 아늑해 보이지 않나요? ✨`,
        color: 16100911,
        image: { url: 'attachment://room.jpg' },
        footer: { text: '테일즈런너 밤콩 길드 웹 시스템' },
        timestamp: new Date().toISOString(),
      },
    ],
  };

  const body = new FormData();
  body.append('payload_json', JSON.stringify(payload));
  body.append('file', file, 'room.jpg');

  try {
    const res = await fetch(webhookUrl, { method: 'POST', body });
    if (!res.ok) {
      console.error('디스코드 웹후크 실패:', res.status, await res.text());
      await releaseShare(member.discordId, slot.at);
      return { ok: false, message: '디스코드 전송에 실패했습니다.' };
    }
    return { ok: true, message: '디스코드 자랑하기 성공!' };
  } catch (error) {
    console.error('디스코드 전송 에러:', error);
    await releaseShare(member.discordId, slot.at);
    return { ok: false, message: '디스코드 전송에 실패했습니다.' };
  }
}