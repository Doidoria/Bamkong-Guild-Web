// app/components/JoinSteps.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ClipboardCheck, Copy, MessageCircle, Sprout, type LucideIcon } from 'lucide-react';
import SectionHeading from './SectionHeading';

interface JoinStep {
  icon: LucideIcon;
  title: string;
  description: string;
  chips: string[];
}

// 가입 절차: 문구 수정은 여기만
const STEPS: JoinStep[] = [
  {
    icon: ClipboardCheck,
    title: '가입 조건 확인',
    description: '나이, 레벨, 디스코드 사용 여부 등 가입 조건을 먼저 확인해 주세요.',
    chips: ['05 ~ 95년생 성인', '홀리윙 이상', '디코 필수 · 마이크 자유'],
  },
  {
    icon: Copy,
    title: '가입 양식 복사',
    description: '아래 가입 문의 영역에서 양식을 복사해요. 버튼 한 번이면 끝!',
    chips: ['닉네임', '접속시간대', '나이', '성별', '레벨'],
  },
  {
    icon: MessageCircle,
    title: '1:1 오픈톡 문의',
    description: '오픈톡방에 복사한 양식을 남기고, 운영진과 가볍게 대화를 나눠요.',
    chips: ['양식 붙여넣기', '가벼운 대화'],
  },
  {
    icon: Sprout,
    title: '디스코드 서버 입장',
    description: '대화 후 길드 디스코드 서버로 안내해 드려요. 디스코드로 로그인하면 길드원 전용 밤콩 온실도 열려요!',
    chips: ['길드 디스코드', '밤콩 온실 입장'],
  },
];

/**
 * 스티키 스크롤: 왼쪽 제목·진행 표시는 고정, 오른쪽 단계가 스크롤됨 (lg 이상)
 * - 현재 단계는 IntersectionObserver로 화면 가운데 띠에 들어온 카드만 감지 → 바뀔 때만 리렌더
 * - 모바일에선 고정 없이 카드를 순서대로 나열
 */
export default function JoinSteps() {
  const [active, setActive] = useState(0);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.index);
          if (!Number.isNaN(index)) setActive(index);
        }
      },
      // 화면 세로 가운데 10% 띠에 걸친 카드를 현재 단계로 판단
      { rootMargin: '-45% 0px -45% 0px' },
    );
    stepRefs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const scrollToStep = (index: number) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    stepRefs.current[index]?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  };

  const progress = STEPS.length > 1 ? active / (STEPS.length - 1) : 1;

  return (
    <section id="how-to-join" className="scroll-mt-24 max-w-6xl mx-auto px-6 pt-16 md:pt-20 pb-10">
      <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-10 lg:gap-16">
        {/* 왼쪽: 고정 영역 */}
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading eyebrow="HOW TO JOIN" title={<>가입은<br />이렇게 진행돼요</>} description="4단계면 밤콩 길드원이 될 수 있어요." />

          <ol aria-label="가입 단계" className="relative hidden lg:grid gap-1">
            {/* 진행 선: 높이 대신 scaleY로 채워서 레이아웃 재계산 없음 */}
            <span aria-hidden className="absolute left-[21px] top-6 bottom-6 w-0.5 bg-white/10" />
            <span
              aria-hidden
              style={{ transform: `scaleY(${progress})` }}
              className="absolute left-[21px] top-6 bottom-6 w-0.5 origin-top bg-amber-400 transition-transform duration-500 ease-out motion-reduce:transition-none"
            />
            {STEPS.map((step, i) => {
              const isActive = i === active;
              const isDone = i < active;
              return (
                <li key={step.title}>
                  <button
                    type="button"
                    onClick={() => scrollToStep(i)}
                    aria-current={isActive ? 'step' : undefined}
                    className="relative flex w-full items-center gap-4 rounded-2xl py-2.5 pr-3 text-left cursor-pointer group"
                  >
                    <span
                      className={`relative z-10 inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-full border text-base transition-colors duration-300 ${
                        isActive
                          ? 'bg-amber-400 border-amber-400 text-stone-900'
                          : isDone
                            ? 'bg-[#2a1f12] border-amber-400/60 text-amber-300'
                            : 'bg-[#15120f] border-white/15 text-stone-400'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span
                      className={`text-lg transition-colors duration-300 ${
                        isActive ? 'text-white' : 'text-stone-500 group-hover:text-stone-300'
                      }`}
                    >
                      {step.title}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <a
            href="#contact"
            className="group mt-8 hidden lg:inline-flex items-center gap-2 h-[52px] px-6 rounded-2xl bg-amber-400 hover:bg-amber-300 text-stone-900 text-[17px] transition-colors"
          >
            가입 문의하러 가기
            <ArrowRight className="w-[18px] h-[18px] transition-transform group-hover:translate-x-1" aria-hidden />
          </a>
        </div>

        {/* 오른쪽: 스크롤되는 단계 카드 */}
        <ol className="grid gap-4 lg:gap-0">
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            const isActive = i === active;
            return (
              <li
                key={step.title}
                ref={(el) => {
                  stepRefs.current[i] = el;
                }}
                data-index={i}
                className="lg:min-h-[60vh] lg:flex lg:items-center"
              >
                <article
                  className={`relative w-full overflow-hidden rounded-3xl border p-7 md:p-10 bg-gradient-to-br from-[#1c1813] to-[#15120f] transition duration-500 ease-out motion-reduce:transition-none ${
                    isActive ? 'border-amber-400/40' : 'border-white/[0.07] lg:opacity-35 lg:scale-[0.97]'
                  }`}
                >
                  {/* 큰 단계 번호 장식 */}
                  <span aria-hidden className="absolute right-6 -top-4 text-[120px] md:text-[150px] leading-none text-amber-400/[0.07] select-none">
                    {String(i + 1).padStart(2, '0')}
                  </span>

                  <div className="relative">
                    <span className="inline-flex w-14 h-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-400">
                      <Icon className="w-7 h-7" aria-hidden />
                    </span>
                    <p className="mt-6 text-sm tracking-[0.14em] text-amber-400">STEP {i + 1}</p>
                    <h3 className="mt-1.5 text-[28px] md:text-[34px] leading-tight text-white break-keep">{step.title}</h3>
                    <p className="mt-3 max-w-lg text-base md:text-[17px] leading-relaxed text-stone-300 break-keep">{step.description}</p>
                    <ul className="mt-6 flex flex-wrap gap-2">
                      {step.chips.map((chip) => (
                        <li key={chip} className="px-3.5 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-sm text-stone-200">
                          {chip}
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
