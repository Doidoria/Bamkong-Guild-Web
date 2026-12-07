# 밤콩 길드 웹 (Bamkong Guild Web)

테일즈런너 "밤콩" 길드에서 실제로 사용하는 길드 웹 서비스입니다.
디스코드 로그인으로 길드원을 확인하고, 길드원 관리·육성 게임·익명 문의를 제공합니다.

- 배포: https://bamkong-guild-web.vercel.app/
- 기간: 2026.09 ~ (운영 중)
- 인원: 1인 (기획, 프론트엔드, 백엔드, 배포)

![메인 화면](docs/screenshots/main.jpg)

<br>

## 목차

1. [주요 기능](#주요-기능)
2. [기술 스택](#기술-스택)
3. [구조](#구조)
4. [설계 포인트 / 보안](#설계-포인트--보안)
5. [폴더 구조](#폴더-구조)
6. [로컬 실행](#로컬-실행)
7. [알려진 한계](#알려진-한계)

<br>

## 주요 기능

| 구분 | 기능 |
| --- | --- |
| 인증 | 디스코드 로그인(NextAuth), 디스코드 봇으로 길드 가입 여부 확인 |
| 관리자 | 길드원 등록·수정·삭제, 경고 증감, 승급 처리 |
| | 이벤트 점수판: 라운드별 순위 입력, 결과를 디스코드로 전송 |
| | 익명 문의 상태 변경·삭제 |
| | 밤콩 키우기 유저 관리: 레벨·행동력·포인트·스킨·방 아이템 조정, 초기화 |
| 밤콩 키우기 | 행동력을 써서 경험치 획득, 레벨업, 100레벨부터 최종 진화 |
| | 상점(행동력·외형 구매), 방 꾸미기, 레벨 보상 랜덤 박스 |
| | 꾸민 방을 이미지로 캡처해 디스코드에 공유 |
| | 일일 미니게임(룰렛·주사위·카드), 점수형 미니게임(도토리 피하기·달려라 밤콩) |
| | 레벨 기준 리더보드(상위 10명) |
| 익명 문의 | 길드원 전용 익명 게시판, 분류·정렬·페이지네이션, 추천/비추천 |
| 기타 | 길드 소개, 추억 앨범, 이벤트 안내 페이지, 옥션 시작 디스코드 알림 |

| 관리자 대시보드 | 밤콩 키우기 |
| --- | --- |
| ![관리자 대시보드](docs/screenshots/admin.jpg) | ![밤콩 키우기](docs/screenshots/game.jpg) |

| 방 꾸미기 |
| --- |
| ![방 꾸미기](docs/screenshots/room.jpg) |

> 길드원 닉네임은 블러 처리했습니다.

<br>

## 기술 스택

| 분류 | 기술 | 사용 이유 |
| --- | --- | --- |
| 프레임워크 | Next.js 16 (App Router), React 19 | Server Action으로 별도 API 서버 없이 서버 로직 작성 |
| 언어 | TypeScript | Server Action 입출력을 `ActionResult<T>` 타입으로 통일 |
| 스타일 | Tailwind CSS 4, Framer Motion | 유틸리티 클래스 스타일링, 화면 전환·연출 애니메이션 |
| 인증 | NextAuth 4 (Discord Provider) | 길드원이 모두 디스코드를 사용하므로 별도 회원가입 없이 로그인 |
| DB | Firebase Admin SDK (Firestore) | 서버에서만 DB에 접근. 클라이언트 SDK는 설치하지 않음 |
| 외부 연동 | Discord API (Bot), Discord Webhook | 길드 가입 여부 확인, 문의·이벤트·옥션 알림 전송 |
| 배포 | Vercel | Next.js 배포 |
| 예약 호출 | Cloudflare Worker | 정해진 시각에 옥션 알림 API 호출 |
| UI 보조 | Lucide React, Sonner, modern-screenshot | 아이콘, 토스트 알림, 방 화면 캡처 |

<br>

## 구조

```mermaid
flowchart LR
    B[브라우저] -->|/admin 요청| P[proxy.ts<br/>관리자 1차 확인]
    P --> L[admin/layout.tsx<br/>관리자 2차 확인]
    B -->|Server Action 호출| A[Server Action<br/>runAdminAction / runMemberAction]
    A -->|길드 가입 확인| D[Discord API<br/>Bot]
    A --> F[Firebase Admin SDK]
    F --> FS[(Firestore)]
    A -->|문의·이벤트·방 공유| W[Discord Webhook]

    CW[Cloudflare Worker] -->|Bearer CRON_SECRET| C["/api/cron/auction"]
    C -->|다음 회차 계산 후 전송| W
```

- 브라우저는 Firestore에 직접 접근하지 않습니다. 모든 읽기·쓰기는 Server Action에서 Admin SDK로 처리합니다.
- Server Action은 `{ ok: true, data } | { ok: false, message }` 형태로 결과를 반환합니다.

### Firestore 컬렉션

| 컬렉션 | 용도 |
| --- | --- |
| `members` | 길드원 정보(등급, 경고, 가입일 등) |
| `event_scores` | 이벤트별 점수판 |
| `bamkong_growth` | 밤콩 키우기 성장 데이터 (문서 ID = Discord ID) |
| `bamkong_rooms` | 방 꾸미기 데이터 (문서 ID = Discord ID) |
| `inquiries` | 익명 문의 |
| `inquiry_reactions` | 문의 추천/비추천 (문서 ID = `문의ID_DiscordID`) |
| `inquiry_meta` | 문의 등록 횟수 제한용 카운터 |

<br>

## 설계 포인트 / 보안

### 1. Firestore 접근을 서버로 한정

- 문제: 클라이언트 SDK를 쓰면 데이터 보호가 Firestore 보안 규칙에만 의존합니다.
- 해결: `firebase` 클라이언트 SDK를 설치하지 않고, `firebase-admin`만 사용합니다. 모든 DB 접근은 Server Action 안에서 `getAdminDb()`로 처리합니다. 권한 검사는 서버 코드에서 합니다.
- 관련 코드: `app/lib/firebaseAdmin.ts`

### 2. 관리자 권한 3단계 검사

- 문제: 페이지 접근만 막으면 Server Action은 외부에서 직접 호출될 수 있습니다.
- 해결:
  1. `proxy.ts`: `/admin/*` 요청에서 로그인 토큰의 Discord ID가 관리자 목록에 없으면 메인으로 이동
  2. `app/admin/layout.tsx`: `getAdminSession()`으로 서버에서 다시 확인
  3. 각 관리자 Server Action: `runAdminAction` 래퍼에서 실행 전 `getAdminSession()` 재확인 (이벤트 점수판 액션은 같은 검사를 하는 파일 내부 래퍼 사용)
- 길드원 기능은 `runMemberAction`으로 감싸고, 세션의 Discord ID로 본인 문서만 읽고 씁니다. 클라이언트가 보낸 사용자 ID는 사용하지 않습니다.
- 관련 코드: `proxy.ts`, `app/lib/auth.ts`, `app/lib/adminAction.ts`, `app/lib/memberAction.ts`

### 3. 요청 시점의 길드 가입 여부 확인

- 문제: 로그인할 때만 확인하면, 길드를 나간 사람도 세션이 유지되는 동안 기능을 쓸 수 있습니다.
- 해결: 길드원 기능 요청마다 디스코드 봇 토큰으로 `GET /guilds/{guild}/members/{user}`를 호출해 가입 여부를 확인합니다. 404면 비회원으로 판정합니다.
- 장애 대응: Discord API가 실패하면 로그인 당시 판정(`isBamkongMember`)으로 대체해 전원이 차단되는 상황을 막습니다.
- 호출 수 절감: 서버 인스턴스 메모리에 5분 캐시를 둡니다.
- 관련 코드: `app/lib/discord.ts`, `app/lib/auth.ts`

### 4. 게임 수치는 서버가 결정

- 문제: 보상·가격·경험치를 클라이언트가 보내면 값을 조작할 수 있습니다.
- 해결: 클라이언트는 행동 ID, 상품 ID, 진화 ID만 보냅니다. 경험치·비용·가격은 서버가 설정 파일(`growthConfig.ts`)에서 찾아 계산합니다. 룰렛·주사위·카드 결과와 레벨 보상 추첨은 서버에서 `crypto.randomInt`로 정합니다.
- 상태 변경은 Firestore 트랜잭션 안에서 읽고, 검증하고, 저장합니다.
- 클라이언트가 보낸 문서 ID는 `assertDocId`로 검사합니다(문자열 여부, `/` 포함 여부, 길이 128자 이하).
- 관련 코드: `app/game/growthActions.ts`, `app/game/room/roomActions.ts`, `app/lib/adminAction.ts`

### 5. 점수형 미니게임 점수 조작 방지

- 문제: 점수형 게임은 점수를 클라이언트에서 계산하므로 임의의 큰 점수를 보낼 수 있습니다.
- 해결:
  1. `startScoreGame`: 서버 시각으로 게임 시작 시각을 저장합니다.
  2. `finishScoreGame`: 시작 기록이 없거나 30분이 지났으면 거부합니다. 경과 시간 × 초당 최대 점수(유예 2초 포함)와 게임별 최대 점수 중 작은 값을 상한으로 두고, 보낸 점수를 그 안으로 자릅니다.
  3. 일일 플레이 횟수는 한국 시간 날짜 기준으로 서버에서 셉니다.
- 관련 코드: `app/game/growthActions.ts`

### 6. 익명 문의

- 문제: 익명이어야 하지만 길드원만 쓸 수 있어야 하고, 도배도 막아야 합니다.
- 해결:
  - `runMemberAction`으로 길드원만 등록할 수 있게 하고, 세션 정보는 문의 문서에 저장하지 않습니다.
  - 전체 등록 횟수 확인과 문의 저장을 하나의 트랜잭션으로 처리해, 동시에 요청이 와도 제한을 넘지 않게 합니다.
  - 추천/비추천은 `문의ID_DiscordID` 문서로 1인 1반응을 보장하고, 카운트 변경과 함께 트랜잭션으로 처리합니다.
- 관련 코드: `app/inquiry/actions.ts`, `app/inquiry/inquiryStore.ts`

### 7. 옥션 알림 예약 호출

- 문제: 정해진 시각마다 디스코드 알림을 보내야 하고, 알림 API는 외부에서 함부로 호출되면 안 됩니다.
- 해결:
  - Cloudflare Worker가 `/api/cron/auction`을 호출합니다.
  - 서버는 `Authorization: Bearer <CRON_SECRET>`을 검증합니다. `CRON_SECRET`이 설정되지 않았으면 요청을 처리하지 않습니다(`Bearer undefined` 통과 방지).
  - 알림 내용의 회차는 Worker가 보내지 않고, 서버가 호출 시각을 한국 시간으로 바꿔 다음 회차를 계산합니다.
- 관련 코드: `app/api/cron/auction/route.ts`, `app/api/cron/auction/schedule.ts`
- Worker 코드는 이 레포에 포함되어 있지 않습니다. 실행 주기는 게임 이벤트 일정에 맞춰 Worker 쪽에서 바꿉니다. 회차 정보는 서버가 계산하므로 주기가 바뀌어도 API 코드는 그대로입니다.

### 그 외

- 디스코드 웹훅 전송 시 `allowed_mentions: { parse: [] }`로 `@everyone` 등 멘션을 막고, 닉네임·문의 내용의 마크다운 문자를 이스케이프합니다.
- 방 공유 시 표시 이름은 클라이언트 값이 아니라 세션의 길드 닉네임을 사용합니다. 업로드 이미지는 JPEG, 4MB 이하만 받습니다.

<br>

## 폴더 구조

실제 코드는 `bamkong-guild/` 아래에 있습니다.

```
bamkong-guild/
├── proxy.ts                  # /admin 1차 권한 확인 (Next.js 16 proxy)
└── app/
    ├── lib/                  # 서버 공통 모듈
    │   ├── auth.ts           #   getAdminSession, getGuildMemberSession
    │   ├── adminAction.ts    #   runAdminAction, assertDocId
    │   ├── memberAction.ts   #   runMemberAction
    │   ├── discord.ts        #   봇으로 길드 가입 여부 조회
    │   ├── discordWebhook.ts #   웹훅 전송
    │   └── firebaseAdmin.ts  #   Admin SDK 초기화
    ├── api/
    │   ├── auth/[...nextauth]/   # NextAuth (Discord)
    │   └── cron/auction/         # 옥션 알림 예약 호출 API
    ├── admin/                # 관리자: 길드원, event/, game/, inquiries/
    ├── game/                 # 밤콩 키우기 (growthActions.ts, room/, shop, minigames)
    ├── minigames/            # 일일 미니게임
    ├── inquiry/              # 익명 문의 게시판
    ├── events/               # 이벤트 안내
    ├── album/                # 추억 앨범
    └── components/           # 공용 UI 컴포넌트
```

<br>

## 로컬 실행

```bash
cd bamkong-guild
npm install
# .env.local 작성 (아래 환경변수 참고)
npm run dev
```

- Node.js: v24.14.0 (개발 환경 기준)
- 디스코드 애플리케이션의 OAuth2 Redirect에 `http://localhost:3000/api/auth/callback/discord`를 등록해야 합니다.

### 환경변수

값은 `.env.local`(git 제외)과 Vercel 환경변수에만 둡니다.

| 이름 | 용도 | 사용 위치 |
| --- | --- | --- |
| `DISCORD_CLIENT_ID` | 디스코드 OAuth 클라이언트 ID | `api/auth/[...nextauth]/route.ts` |
| `DISCORD_CLIENT_SECRET` | 디스코드 OAuth 클라이언트 시크릿 | `api/auth/[...nextauth]/route.ts` |
| `NEXTAUTH_SECRET` | 세션 JWT 서명 키 (NextAuth가 직접 읽음) | NextAuth, `proxy.ts`(withAuth) |
| `NEXTAUTH_URL` | 서비스 기본 URL. 로컬은 `http://localhost:3000` (NextAuth가 직접 읽음) | NextAuth |
| `DISCORD_BOT_TOKEN` | 길드 가입 여부 조회용 봇 토큰 | `lib/discord.ts` |
| `NEXT_BAMKONG_GUILD_ID` | 밤콩 디스코드 서버 ID | `lib/discord.ts` |
| `NEXT_ADMIN_UIDS` | 관리자 Discord ID 목록 (쉼표 구분) | `proxy.ts`, `lib/auth.ts` |
| `FIREBASE_PROJECT_ID` | Firebase 프로젝트 ID | `lib/firebaseAdmin.ts` |
| `FIREBASE_CLIENT_EMAIL` | 서비스 계정 이메일 | `lib/firebaseAdmin.ts` |
| `FIREBASE_PRIVATE_KEY` | 서비스 계정 비공개 키 (`\n` 이스케이프 형태) | `lib/firebaseAdmin.ts` |
| `CRON_SECRET` | 옥션 알림 API 호출 검증용 Bearer 토큰 | `api/cron/auction/route.ts` |
| `AUCTION_WEBHOOK_URL` | 옥션 알림 디스코드 웹훅 | `api/cron/auction/route.ts` |
| `INQUIRY_WEBHOOK_URL` | 새 문의 관리자 알림 웹훅 (없으면 알림 생략) | `inquiry/actions.ts` |
| `EVENT_WEBHOOK_URL` | 이벤트 결과 전송 웹훅 | `admin/event/actions.ts` |
| `ROOM_WEBHOOK_URL` | 방 자랑하기 이미지 전송 웹훅 | `game/room/actions.ts` |
| `NEXT_PUBLIC_BASE_URL` | 메타데이터 기준 URL (없으면 배포 주소 사용) | `app/layout.tsx` |

<br>

## 알려진 한계

- 길드 가입 여부 캐시는 서버리스 인스턴스 메모리에 있어, 인스턴스마다 따로 유지됩니다.
- 익명 문의 등록 제한은 사용자별이 아니라 전체 기준입니다(익명성을 위해 작성자를 저장하지 않음).
- 문의 목록은 offset 페이지네이션이라 건너뛴 문서도 읽기 횟수에 포함됩니다. 현재 규모에서는 허용 범위로 판단했습니다.
