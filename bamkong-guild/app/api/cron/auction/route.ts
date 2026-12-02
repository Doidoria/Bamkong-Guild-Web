// app/api/cron/auction/route.ts
import { NextResponse } from 'next/server';
import { AUCTION_EVENT_NAME, getUpcomingSlot } from './schedule';

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;

  // 시크릿 미설정 시 "Bearer undefined"로 통과되는 것 방지
  if (!cronSecret) {
    console.error('CRON_SECRET 환경변수가 없습니다.');
    return NextResponse.json({ success: false, error: '서버 설정 오류' }, { status: 500 });
  }

  // Cloudflare Worker가 보내는 Bearer 헤더 검증
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${cronSecret}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  const webhookUrl = process.env.AUCTION_WEBHOOK_URL;
  if (!webhookUrl) {
    console.error('AUCTION_WEBHOOK_URL 환경변수가 없습니다.');
    return NextResponse.json({ success: false, error: '서버 설정 오류' }, { status: 500 });
  }

  // 호출 시각(한국 시간) 기준 다음 회차를 서버가 직접 계산
  const slot = getUpcomingSlot();
  const content = [
    `❄️ **[${AUCTION_EVENT_NAME}]** 입장이 열렸어요! 밤콩 여러분 서둘러 주세요~ 🌰`,
    `> 🚪 입장 가능: **${slot.entryFrom} ~ ${slot.start}**`,
    `> 🔨 옥션 시작: **${slot.start}**`,
    `> 🎁 보상 수령 마감: **${slot.rewardDeadline}**`,
  ].join('\n');

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      cache: 'no-store',
    });

    if (!res.ok) {
      console.error('디스코드 웹후크 실패:', res.status, await res.text());
      return NextResponse.json({ success: false, error: '전송 실패' }, { status: 502 });
    }

    return NextResponse.json({ success: true, message: `${AUCTION_EVENT_NAME} ${slot.start} 회차 알림 전송 완료 🌰` });
  } catch (error) {
    console.error('웹후크 전송 중 에러 발생:', error);
    return NextResponse.json({ success: false, error: '전송 실패' }, { status: 500 });
  }
}
