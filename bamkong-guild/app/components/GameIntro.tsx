// app/components/GameIntro.tsx
import Image from 'next/image';
import { Home, Sprout, type LucideIcon } from 'lucide-react';
import { EVOLUTION_LEVEL, MAX_LEVEL, MAX_SKIN_ID, SCORE_GAME_IDS } from '@/app/game/growthConfig';
import { INVENTORY_ITEMS } from '@/app/game/room/constants/inventory';
import GameEnterButton from './GameEnterButton';
import Reveal from './Reveal';
import SectionHeading from './SectionHeading';
import TiltCard from './effects/TiltCard';

interface GameCard {
  icon: LucideIcon;
  label: string;
  title: string;
  description: string;
  chips: string[];
  image: { src: string; alt: string };
}

// 숫자는 게임 설정값에서 가져와서 레벨·외형·가구가 늘어도 문구가 자동으로 맞음
const GAME_CARDS: GameCard[] = [
  {
    icon: Sprout,
    label: '밤콩 키우기',
    title: '물 주고 햇빛 쬐며 쑥쑥',
    description: `행동력으로 밤콩이를 키워요. Lv.${EVOLUTION_LEVEL}에 최종 진화하고, 명예의 전당에서 길드원들과 순위도 겨뤄요.`,
    chips: [`최대 Lv.${MAX_LEVEL}`, `외형 ${MAX_SKIN_ID}종`, '명예의 전당'],
    image: { src: '/images/game-intro/greenhouse.webp', alt: '밤콩 키우기 화면: 밤콩이 레벨과 성장 버튼, 명예의 전당 순위' },
  },
  {
    icon: Home,
    label: '내 밤콩이 방',
    title: '가구를 모아 꾸미는 나만의 방',
    description: `Lv.${EVOLUTION_LEVEL}부터 열리는 통나무집이에요. 레벨 보상으로 모은 가구를 놓고, 오락실에서 포인트도 벌어요.`,
    chips: [`가구 ${INVENTORY_ITEMS.length}종`, `오락실 게임 ${SCORE_GAME_IDS.length}종`, '방 자랑하기'],
    image: { src: '/images/game-intro/room.webp', alt: '내 밤콩이 방 화면: 벽난로가 있는 통나무집에 가구를 배치한 모습' },
  },
];

/** 05 · GAME — 길드원 전용 밤콩 게임 소개 (서버 컴포넌트) */
export default function GameIntro({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <section id="game" className="scroll-mt-24 max-w-6xl mx-auto px-6 pt-10 pb-16 md:pb-20">
      <div className="mb-8 md:mb-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <SectionHeading
          eyebrow="05 · GAME"
          title={<>길드원만 즐기는<br />밤콩 게임</>}
          description="직접 만든 길드 전용 웹 게임이에요. 길드원이라면 디스코드 로그인만으로 바로 시작돼요."
          className="mb-0"
        />
        <div className="shrink-0">
          <GameEnterButton isAuthenticated={isAuthenticated} />
        </div>
      </div>

      <ul className="grid lg:grid-cols-2 gap-5">
        {GAME_CARDS.map(({ icon: Icon, label, title, description, chips, image }, i) => (
          <li key={label}>
            <Reveal delay={i * 90} className="h-full">
              <TiltCard max={2.5} className="h-full" glareClassName="rounded-[2rem]">
                <article className="group h-full flex flex-col overflow-hidden rounded-[2rem] border border-white/[0.07] hover:border-amber-400/45 bg-gradient-to-b from-[#1c1813] to-[#15120f] transition-colors duration-300">
                  <div className="relative aspect-[16/10] overflow-hidden">
                    <Image
                      src={image.src}
                      alt={image.alt}
                      fill
                      sizes="(min-width: 1152px) 542px, (min-width: 1024px) 50vw, 100vw"
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                  </div>

                  <div className="flex-1 flex flex-col p-6 md:p-8 border-t border-white/[0.07]">
                    <p className="flex items-center gap-2 text-base text-amber-400">
                      <Icon className="w-[18px] h-[18px]" aria-hidden />
                      {label}
                    </p>
                    <h3 className="mt-2 text-[24px] md:text-[28px] leading-tight text-white break-keep">{title}</h3>
                    <p className="mt-3 mb-5 text-base leading-relaxed text-stone-300 break-keep">{description}</p>
                    <ul aria-label={`${label} 특징`} className="mt-auto flex flex-wrap gap-2">
                      {chips.map((chip) => (
                        <li key={chip} className="px-3 py-1.5 rounded-full bg-amber-400/10 text-amber-200 text-sm">
                          {chip}
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              </TiltCard>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}
