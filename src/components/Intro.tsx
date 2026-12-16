import { curatedCourses } from "@/data/curatedCourses";
import { verifiedPlaces } from "@/data/verified";
import { getRegion } from "@/data/seed";
import { stopKind } from "@/lib/places";
import { ArrowRightIcon, CheckIcon } from "./Icons";
import { KIND_TEXT, StopKindTag } from "./StopKindTag";

/**
 * 첫 화면 — 이 도구가 무엇을 발권하는지 실제 코스 한 장으로 보여 준다.
 * 오른쪽 표는 지어낸 예시가 아니라 손수 짠 부산 당일 코스(curatedCourses["busan-1"]) 그대로이고,
 * "이 코스 열어 보기"는 같은 조건의 공유 링크라 눌러 보면 똑같은 코스가 생성된다.
 */
const SAMPLE_KEY = "busan-1" as const;
const sample = curatedCourses[SAMPLE_KEY]!;
const samplePlaces = [...verifiedPlaces, ...(getRegion(sample.region)?.places ?? [])];

function SampleTicket() {
  const day = sample.days[0];
  return (
    <figure className="ticket overflow-hidden">
      <div className="on-issue flex items-center justify-between gap-3 bg-issue px-5 py-3 text-white">
        <span className="font-display text-[17px] font-bold">부산 당일 · 손수 짠 코스</span>
        <span className="rounded-tag bg-white/15 px-2 py-0.5 text-[12px] font-bold">실제 코스</span>
      </div>
      <p className="px-5 pt-4 font-display text-[19px] font-bold leading-snug text-ink">{day.theme}</p>
      <ol className="mt-2 divide-y divide-rule px-5">
        {day.stops.map((s) => {
          const place = samplePlaces.find((p) => p.id === s.placeId);
          const kind = stopKind(place, s.title, s.reason);
          return (
            <li key={s.time} className="grid grid-cols-[56px_minmax(0,1fr)] items-baseline gap-x-3 py-3">
              <span className={`tnum font-num text-[22px] font-bold leading-none ${KIND_TEXT[kind]}`}>{s.time}</span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[16px] font-bold text-ink">{s.title}</span>
                  <StopKindTag kind={kind} place={place} />
                </span>
                <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink-2">{s.reason}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="perf mt-1 flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <span className="text-[13px] text-ink-2">
          예상 경비{" "}
          <span className="tnum font-num text-[22px] font-bold text-ink">{sample.estCostKrw.toLocaleString()}</span>
          <span className="text-[14px] font-bold text-ink">원</span>
        </span>
        <a
          href={`/?region=${sample.region}&days=${sample.days.length}`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-bold text-issue underline decoration-issue/40 underline-offset-4 hover:decoration-issue"
        >
          이 코스 열어 보기
          <ArrowRightIcon className="h-4 w-4" />
        </a>
      </div>
      <figcaption className="sr-only">손수 짠 부산 당일 코스 예시</figcaption>
    </figure>
  );
}

const RULES = ["하루 한 번 고온욕에 집중", "입욕 전후로 여유 시간", "수분 500ml를 챙기는 동선"];

export function Intro() {
  return (
    <section className="guilloche border-b border-rule" aria-labelledby="intro-heading">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 sm:px-6 md:py-14 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-8">
        <div className="lg:col-span-7">
          <h1
            id="intro-heading"
            className="font-display text-[clamp(2.25rem,5.4vw,3.75rem)] font-bold leading-[1.12] tracking-[-0.015em] text-ink"
          >
            탕을 중심에 둔 하루,
            <br />
            시간표로 받아 보세요
          </h1>
          <p className="mt-5 max-w-[34rem] text-[16px] leading-[1.75] text-ink-2 md:text-[17px]">
            사우나·찜질방·온천을 축으로 맛집과 볼거리, 숙소를 하루의 리듬으로 엮습니다. 지역과 취향만 고르면
            시간대별 동선이 나옵니다.
          </p>
          <ul className="mt-6 flex flex-col gap-2 text-[15px] font-semibold text-ink sm:flex-row sm:flex-wrap sm:gap-x-5">
            {RULES.map((r) => (
              <li key={r} className="flex items-center gap-2">
                <CheckIcon className="h-4 w-4 text-issue" />
                {r}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <a href="#plan" className="btn-primary px-6">
              내 코스 만들기
              <ArrowRightIcon className="h-4 w-4" />
            </a>
            <a
              href="#guides"
              className="inline-flex min-h-[44px] items-center text-[15px] font-bold text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-issue"
            >
              여행 가이드 읽기
            </a>
          </div>
          <p className="mt-8 text-[13px] text-ink-2">
            <span className="whitespace-nowrap">17개 시도·경주</span> ·{" "}
            <span className="whitespace-nowrap">시군구 230곳</span> ·{" "}
            <span className="whitespace-nowrap">공식 출처를 확인한 장소 6곳</span>
          </p>
        </div>
        <div className="lg:col-span-5">
          <SampleTicket />
        </div>
      </div>
    </section>
  );
}
