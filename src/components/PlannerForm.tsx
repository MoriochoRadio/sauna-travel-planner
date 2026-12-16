"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import type { PlannerInput, Preference, Place } from "@/data/schema";
import { getRegion } from "@/data/seed";
import { getSigungus, type Sigungu } from "@/data/sigungu";
import { shareUrl } from "@/data/share";
import { curatedCourses } from "@/data/curatedCourses";
import { ALL_REGIONS, NOTE_MAX, REGION_LABELS } from "@/data/schema";
import { CourseDays, coursePoints, resolveCourse } from "./CourseView";
import { CourseSkeleton } from "./CourseSkeleton";
import { MapEmbed } from "./MapEmbed";
import { PlaceList, placePoints, placesFor, type PlaceTab } from "./PlaceList";
import { RegionMapPicker } from "./RegionMapPicker";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronRightIcon,
  CopyIcon,
  HotSpringIcon,
  RefreshIcon,
} from "./Icons";
import { KIND_BG } from "./StopKindTag";
import type { Course } from "./types";

const REGIONS = ALL_REGIONS.map((id) => ({ id, name: REGION_LABELS[id] }));

const PREFS: { id: Preference; label: string }[] = [
  { id: "quiet", label: "조용한" },
  { id: "budget", label: "가성비" },
  { id: "premium", label: "프리미엄" },
  { id: "family", label: "가족" },
  { id: "solo", label: "혼자" },
  { id: "outdoor_spa", label: "야외온천" },
  { id: "foodie", label: "음식중심" },
];

/**
 * 어떤 쉼이 필요한가요 — 기간·취향·여행 모드를 한 번에 정하는 빠른 선택.
 * 버튼 글자에 "N일"을 넣지 않는다 — 기간 버튼과 이름이 겹치면 안 된다.
 */
const SCENES: {
  id: string;
  title: string;
  description: string;
  hint: string;
  days: number;
  prefs: Preference[];
  onsenFocus: boolean;
}[] = [
  {
    id: "city",
    title: "도시의 여백",
    description: "이동을 줄이고 실내 휴식을 중심에 둡니다",
    hint: "당일, 조용한",
    days: 1,
    prefs: ["quiet"],
    onsenFocus: false,
  },
  {
    id: "nature",
    title: "자연의 온도",
    description: "노천탕과 산책을 하루의 축으로 삼습니다",
    hint: "1박 이상, 야외온천, 온천 중심",
    days: 2,
    prefs: ["outdoor_spa"],
    onsenFocus: true,
  },
  {
    id: "together",
    title: "함께 쉬는 시간",
    description: "동행의 속도에 맞춰 간격을 넉넉히 둡니다",
    hint: "1박 이상, 가족",
    days: 2,
    prefs: ["family"],
    onsenFocus: false,
  },
];

const STEPS = [
  { n: 1, label: "지역" },
  { n: 2, label: "사우나" },
  { n: 3, label: "옵션" },
] as const;

type Step = 1 | 2 | 3;

/** /api/course 오류 코드를 사람이 읽는 문장으로 */
const ERROR_TEXT: Record<string, string> = {
  rate_limited: "요청이 잠시 너무 많았어요. 1분쯤 뒤에 다시 시도해 주세요.",
  invalid_region: "지역 값이 올바르지 않아요. 지역을 다시 골라 주세요.",
  invalid_days: "기간은 1일부터 4일까지 고를 수 있어요.",
  invalid_preference: "취향 값이 올바르지 않아요. 취향을 다시 골라 주세요.",
  invalid_input: "입력값을 확인해 주세요.",
  generation_failed: "코스를 만드는 중에 문제가 생겼어요. 다시 시도해 주세요.",
};

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

const SAMPLE = curatedCourses["busan-1"];

function Section({ title, help, children }: { title: string; help?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <div>
        <h2 className="field-label">{title}</h2>
        {help && <p className="field-help mt-0.5">{help}</p>}
      </div>
      {children}
    </div>
  );
}

/** 지도 위 범례 — 핀 색이 무엇인지 */
function Legend() {
  const items = [
    { k: "bath" as const, label: "탕" },
    { k: "meal" as const, label: "식사" },
    { k: "sight" as const, label: "볼거리" },
    { k: "stay" as const, label: "숙소" },
  ];
  return (
    <ul className="pointer-events-none absolute bottom-3 left-3 z-[500] flex gap-3 rounded-ctl bg-surface/95 px-3 py-2 text-[12px] font-medium text-ink-2 shadow-float">
      {items.map((i) => (
        <li key={i.k} className="flex items-center gap-1.5">
          <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${KIND_BG[i.k]}`} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

export function PlannerForm({
  initialInput,
  autoSubmit,
}: {
  initialInput?: PlannerInput | null;
  autoSubmit?: boolean;
}) {
  const [region, setRegion] = useState<PlannerInput["region"]>(initialInput?.region ?? "gangwon");
  const [sigungu, setSigungu] = useState<string | undefined>(initialInput?.sigungu);
  const [mapMode, setMapMode] = useState<"dropdown" | "nationwide">("dropdown");
  const [onsenFocus, setOnsenFocus] = useState(initialInput?.onsenFocus ?? false);
  const [days, setDays] = useState(initialInput?.days ?? 2);
  const [prefs, setPrefs] = useState<Preference[]>(initialInput?.preferences ?? []);
  const [includeLodging, setIncludeLodging] = useState(initialInput?.includeLodging ?? true);
  const [note, setNote] = useState(initialInput?.note ?? "");
  const [anchorSaunaId, setAnchorSaunaId] = useState<string | undefined>(initialInput?.anchorSaunaId);
  const [step, setStep] = useState<Step>(1);
  const [maxStepReached, setMaxStepReached] = useState<Step>(1);
  const [tab, setTab] = useState<PlaceTab>("bath");
  const [loading, setLoading] = useState(false);
  const [course, setCourse] = useState<Course | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [livePreview, setLivePreview] = useState<any[]>([]);
  const [livePreviewLoading, setLivePreviewLoading] = useState(false);
  const [share, setShare] = useState<{ url: string; copied: boolean } | null>(null);
  const [activeDay, setActiveDay] = useState(1);
  const [selectedStop, setSelectedStop] = useState<string | undefined>();
  const livePreviewSeq = useRef(0);
  const topRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);

  const regionData = getRegion(region);
  const anchorSauna = regionData?.places.find((p) => p.id === anchorSaunaId);
  const sigunguList = getSigungus(region);
  const sigunguLabel = sigungu ? sigunguList.find((s) => s.id === sigungu)?.fullName : undefined;
  const prefLabels = prefs.map((p) => PREFS.find((x) => x.id === p)?.label).filter(Boolean);
  const placeLabel = `${REGION_LABELS[region]}${sigunguLabel ? ` ${sigunguLabel.replace(/^\S+\s/, "")}` : ""}`;

  const resolved = useMemo(() => (course ? resolveCourse(course) : []), [course]);

  // 단계가 바뀌거나 코스가 도착했는데 플래너 머리가 화면 위로 지나가 있으면 다시 보여 준다.
  // (긴 사우나 목록 맨 아래에서 "다음"을 누르면 짧은 다음 단계의 아래쪽 빈 곳에 서 있게 되던 문제)
  const revealTop = () => {
    requestAnimationFrame(() => {
      const el = topRef.current;
      if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
    });
  };

  const goToStep = (s: Step) => {
    setStep(s);
    setMaxStepReached((prev) => (prev > s ? prev : s));
    revealTop();
  };

  const togglePref = (p: Preference) =>
    setPrefs((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));

  const currentInput = (): PlannerInput => ({
    region,
    sigungu,
    days,
    preferences: prefs,
    note: note || undefined,
    anchorSaunaId,
    onsenFocus,
    includeLodging,
  });

  const submit = async () => {
    setLoading(true);
    setError(null);
    setShare(null);
    try {
      const res = await fetch("/api/course", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(currentInput()),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(ERROR_TEXT[j.error as string] ?? "코스를 받지 못했어요. 다시 시도해 주세요.");
        return;
      }
      setCourse(await res.json());
      setActiveDay(1);
      setSelectedStop(undefined);
      revealTop();
    } catch {
      setError("네트워크에 연결하지 못했어요. 연결을 확인하고 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  };

  // 공유 URL로 진입 시 자동 생성
  useEffect(() => {
    if (autoSubmit && !course && !loading) {
      submit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSubmit]);

  // 지역 바뀌면 선택 사우나/시군구 초기화
  const onRegionChange = (id: PlannerInput["region"]) => {
    setRegion(id);
    setSigungu(undefined);
    setAnchorSaunaId(undefined);
  };

  // 지도/드롭다운에서 시군구 선택 시 해당 region인지 보정 + 실시간 사우나 미리보기
  const onSigunguSelect = (s: Sigungu) => {
    if (s.region !== region) {
      setRegion(s.region);
      setAnchorSaunaId(undefined);
    }
    setSigungu(s.id);
    const seq = ++livePreviewSeq.current;
    setLivePreviewLoading(true);
    setLivePreview([]);
    fetch(`/api/places?region=${s.region}&sigungu=${s.id}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== livePreviewSeq.current) return; // 이후 선택으로 이미 무효화된 응답
        setLivePreview(j.places ?? []);
      })
      .catch(() => {
        if (seq !== livePreviewSeq.current) return;
        setLivePreview([]);
      })
      .finally(() => {
        if (seq === livePreviewSeq.current) setLivePreviewLoading(false);
      });
  };

  const copyShare = async () => {
    // 직렬화 규칙은 share.ts 한 곳에만 두고 여기서는 그대로 쓴다(한글 시군구 id 인코딩).
    const url = shareUrl(window.location.origin, currentInput());
    let copied = false;
    try {
      await navigator.clipboard?.writeText(url);
      copied = !!navigator.clipboard;
    } catch {
      copied = false;
    }
    setShare({ url, copied });
  };

  // 움직임 줄이기를 켠 사람에게는 부드러운 스크롤 대신 바로 이동
  const motion = (): ScrollBehavior =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const isDesktop = () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;

  // 지도 핀 → 목록의 그 장소로
  const onPinSelect = (id: string) => {
    setSelectedStop(id);
    document.getElementById(`stop-${id}`)?.scrollIntoView({ block: "start", behavior: motion() });
  };
  // 목록 번호 → 지도에서 그 핀으로 (좁은 화면에서는 지도가 위에 있으므로 지도까지 올라간다)
  const onLocate = (id: string) => {
    const day = Number(id.slice(1, id.indexOf("-")));
    setActiveDay(day);
    setSelectedStop(id);
    if (!isDesktop()) mapRef.current?.scrollIntoView({ block: "start", behavior: motion() });
  };
  const pickDay = (d: number) => {
    setActiveDay(d);
    if (isDesktop()) document.getElementById(`day-${d}`)?.scrollIntoView({ block: "start", behavior: motion() });
  };

  /* ───────────────── 지도 칸 ───────────────── */
  let mapNode: React.ReactNode;
  if (course) {
    mapNode = (
      <>
        <MapEmbed
          className="h-full w-full"
          points={coursePoints(resolved, activeDay)}
          selectedId={selectedStop}
          onSelect={onPinSelect}
          route
          ariaLabel={`${activeDay}일차 동선 지도 — 핀 번호는 일정 번호와 같습니다`}
        />
        {course.days.length > 1 && (
          <div
            className="absolute left-3 top-3 z-[500] flex gap-1 rounded-ctl bg-surface p-1 shadow-float"
            role="group"
            aria-label="지도에 표시할 날짜"
          >
            {course.days.map((d) => (
              <button
                key={d.day}
                type="button"
                aria-pressed={activeDay === d.day}
                onClick={() => pickDay(d.day)}
                className="seg min-h-[44px] px-3 text-[13px] aria-pressed:bg-ink aria-pressed:text-white sm:min-h-[36px]"
              >
                {d.day}일차
              </button>
            ))}
          </div>
        )}
        <Legend />
      </>
    );
  } else if (step === 1) {
    mapNode = (
      <RegionMapPicker
        className="h-full w-full"
        mode={mapMode === "nationwide" ? "nationwide" : "region"}
        region={region}
        selectedId={sigungu}
        onSelect={onSigunguSelect}
      />
    );
  } else if (regionData) {
    const list = placesFor(regionData, step === 3 ? "bath" : tab);
    mapNode = (
      <>
        <MapEmbed
          className="h-full w-full"
          points={placePoints(list)}
          selectedId={anchorSaunaId}
          onSelect={(id) => {
            setAnchorSaunaId(id);
            if (step === 2)
              document.getElementById(`place-${id}`)?.scrollIntoView({ block: "center", behavior: motion() });
          }}
          ariaLabel={`${regionData.name} ${tab === "stay" && step === 2 ? "숙소" : "사우나·온천"} 위치 지도 — 핀 번호는 목록 번호와 같습니다`}
        />
        <Legend />
      </>
    );
  }

  /* ───────────────── 왼쪽 머리 ───────────────── */
  const stepNav = (
    <nav aria-label="코스 만들기 단계" className="mt-6">
      <ol className="grid grid-cols-3 gap-2">
        {STEPS.map(({ n, label }) => {
          const reachable = n <= maxStepReached;
          const active = step === n;
          const done = n < step;
          return (
            <li key={n}>
              <button
                type="button"
                disabled={!reachable}
                onClick={() => goToStep(n as Step)}
                aria-current={active ? "step" : undefined}
                className="group flex min-h-[44px] w-full flex-col justify-end gap-2 text-left disabled:cursor-not-allowed"
              >
                <span
                  className={`flex items-center gap-1 text-[14px] ${
                    active
                      ? "font-semibold text-ink"
                      : reachable
                        ? "font-medium text-ink-2 group-hover:text-ink"
                        : "font-medium text-ink-3"
                  }`}
                >
                  {done && <CheckIcon className="h-3.5 w-3.5 text-brand" />}
                  {label}
                </span>
                <span className={`h-1 w-full rounded-full ${active || done ? "bg-brand" : "bg-line"}`} />
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 truncate text-[13px] text-ink-3">
        {placeLabel}, {anchorSauna ? anchorSauna.name : "사우나 자동 추천"}, {days}일
        {prefLabels.length ? `, ${prefLabels.join(", ")}` : ""}
      </p>
    </nav>
  );

  const intro = (
    <div className="px-5 pt-7 sm:px-6 lg:pt-9">
      <h1 id="intro-heading" className="text-[24px] font-bold leading-[1.3] tracking-[-0.02em] text-ink sm:text-[28px]">
        <span className="whitespace-nowrap">사우나·온천을 중심에 둔</span>{" "}
        <span className="whitespace-nowrap">국내 여행 코스</span>
      </h1>
      {/* 설명과 예시 링크는 처음 단계에서만 — 다음 단계부터는 목록에 자리를 내준다 */}
      {step === 1 && (
        <>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
            전국 17개 시도와 경주 온천지구, 230개 시군구에서 사우나와 온천을 찾고, 실시간 장소 데이터와 검증한
            큐레이션으로 시간대별 동선을 만들어 드립니다.
          </p>
          {SAMPLE && (
            <a
              href={`/?region=${SAMPLE.region}&days=${SAMPLE.days.length}`}
              className="mt-3 inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
            >
              예시로 부산 당일 코스 보기
              <ChevronRightIcon className="h-4 w-4 text-ink-3" />
            </a>
          )}
        </>
      )}
      {stepNav}
    </div>
  );

  /* ───────────────── 코스 결과 ───────────────── */
  if (course) {
    const regionLabel = REGION_LABELS[course.region as keyof typeof REGION_LABELS] ?? course.region;
    const stopCount = course.days.reduce((n, d) => n + d.stops.length, 0);
    return (
      <div ref={topRef} className="planner planner--course scroll-mt-[var(--header-h)]">
        <div className="planner-head px-5 pb-5 pt-6 sm:px-6 lg:pt-8">
          <h1 id="intro-heading" className="sr-only">사우나 여행 코스 메이커</h1>
          <button
            type="button"
            className="-ml-2 inline-flex min-h-[44px] items-center gap-1 rounded-md px-2 text-[14px] font-medium text-ink-2 hover:bg-sunken hover:text-ink"
            onClick={() => {
              setCourse(null);
              setShare(null);
              goToStep(2);
            }}
          >
            <ArrowLeftIcon className="h-4 w-4" />
            사우나 다시 고르기
          </button>
          <h2
            id="course-title"
            className="mt-2 text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink sm:text-[30px]"
          >
            {regionLabel} · {course.days.length}일 코스
          </h2>
          <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-ink-2">
            {course.curated ? (
              <>
                <CheckIcon className="h-4 w-4 text-sight" />
                검증한 장소로 직접 짠 추천 코스
              </>
            ) : (
              "고른 지역·기간·취향으로 자동 구성한 코스"
            )}
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{course.summary}</p>

          <dl className="mt-5 grid grid-cols-[auto_auto_1fr] divide-x divide-line rounded-card border border-line">
            <div className="px-4 py-3">
              <dt className="text-[12px] text-ink-3">기간</dt>
              <dd className="tnum mt-0.5 text-[17px] font-semibold text-ink">{course.days.length}일</dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-[12px] text-ink-3">장소</dt>
              <dd className="tnum mt-0.5 text-[17px] font-semibold text-ink">{stopCount}곳</dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-[12px] text-ink-3">예상 비용</dt>
              <dd className="tnum mt-0.5 text-[17px] font-semibold text-ink">
                약 {course.estCostKrw.toLocaleString()}원
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-3">
            시각은 권장 순서예요. 이동 시간은 따로 계산하지 않았고, 거리는 직선거리예요.
          </p>

          <div className="mt-5 flex gap-2">
            <button type="button" className="btn-primary flex-1 whitespace-nowrap px-4" onClick={copyShare}>
              <CopyIcon className="h-4 w-4" />
              코스 공유 URL 복사
            </button>
            <button type="button" className="btn-secondary" onClick={submit} disabled={loading}>
              <RefreshIcon className="h-4 w-4" />
              <span className="sr-only min-[400px]:not-sr-only">다시 만들기</span>
            </button>
          </div>
          <div aria-live="polite">
            {share && (
              <div className="mt-3 space-y-2">
                <p className="flex items-start gap-1.5 text-[13px] font-medium leading-snug text-ink-2">
                  {share.copied ? (
                    <>
                      <CheckIcon className="mt-[1px] h-4 w-4 shrink-0 text-sight" />
                      링크를 복사했어요. 열면 같은 조건으로 코스가 다시 만들어져요.
                    </>
                  ) : (
                    "자동으로 복사하지 못했어요. 아래 주소를 직접 복사해 주세요."
                  )}
                </p>
                <input
                  readOnly
                  value={share.url}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="공유 URL"
                  className="field tnum min-h-[40px] bg-sunken text-[13px] text-ink-2"
                />
              </div>
            )}
          </div>
        </div>

        <div ref={mapRef} className="planner-map scroll-mt-[var(--header-h)]">
          <div className="relative h-[300px] sm:h-[380px] lg:sticky lg:top-[var(--header-h)] lg:h-[calc(100dvh-var(--header-h))]">
            {mapNode}
          </div>
        </div>

        <div className="planner-body enter">
          {loading ? (
            <div className="border-t border-line px-5 py-6 sm:px-6">
              <CourseSkeleton />
            </div>
          ) : (
            <section aria-labelledby="course-title">
              <CourseDays
                days={resolved}
                course={course}
                selectedId={selectedStop}
                onLocate={onLocate}
                onActiveDay={setActiveDay}
              />
            </section>
          )}
        </div>
      </div>
    );
  }

  /* ───────────────── 단계별 본문 ───────────────── */
  // 단계 버튼 줄 — 패널 아래에 붙어 있다. 안쪽 여백이 있는 단계(1·3)에서는 여백만큼 밖으로 넓힌다
  const footer = (children: React.ReactNode, inset = true) => (
    <div
      className={`sticky bottom-0 z-10 mt-8 flex gap-2 border-t border-line bg-surface/95 px-5 py-3 backdrop-blur-sm sm:px-6 ${
        inset ? "-mx-5 sm:-mx-6" : ""
      }`}
    >
      {children}
    </div>
  );
  const backButton = (to: Step) => (
    <button type="button" className="btn-secondary px-4" onClick={() => goToStep(to)}>
      <ArrowLeftIcon className="h-4 w-4" />
      <span className="sr-only sm:not-sr-only">이전</span>
    </button>
  );

  let body: React.ReactNode;
  if (loading) {
    body = (
      <div className="px-5 py-6 sm:px-6">
        <CourseSkeleton />
      </div>
    );
  } else if (step === 1) {
    body = (
      <section className="enter space-y-7 px-5 pt-6 sm:px-6" aria-label="1단계 지역">
        <Section title="지역">
          <select
            className="field"
            value={region}
            onChange={(e) => onRegionChange(e.target.value as PlannerInput["region"])}
            aria-label="지역 선택"
          >
            {REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Section>

        <Section title="세부 지역" help="고르지 않으면 지역 전체에서 찾아요. 지도의 점을 눌러도 돼요.">
          <select
            name="sigungu"
            className="field"
            value={sigungu ?? ""}
            onChange={(e) => {
              const id = e.target.value;
              if (!id) {
                setSigungu(undefined);
                return;
              }
              const s = sigunguList.find((x) => x.id === id);
              if (s) onSigunguSelect(s);
            }}
            aria-label="세부 지역 선택"
          >
            <option value="">전체 (세부 지역 미지정)</option>
            {sigunguList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName}
              </option>
            ))}
          </select>
          <div className="segmented grid-cols-2" role="group" aria-label="지도 범위">
            <button
              type="button"
              onClick={() => setMapMode("dropdown")}
              className="seg"
              aria-pressed={mapMode === "dropdown"}
            >
              이 지역 지도
            </button>
            <button
              type="button"
              onClick={() => setMapMode("nationwide")}
              className="seg"
              aria-pressed={mapMode === "nationwide"}
            >
              전국 지도에서 직접 선택
            </button>
          </div>

          {sigungu && (
            <div className="rounded-card border border-line px-4 py-3.5" aria-live="polite">
              <p className="text-[14px] font-semibold text-ink">{sigunguLabel ?? "선택한 세부 지역"} 근처 사우나</p>
              <p className="text-[12px] text-ink-3">카카오 실시간 검색</p>
              {livePreviewLoading ? (
                <div className="mt-3 space-y-2" aria-label="불러오는 중">
                  <span className="skeleton block h-3.5 w-2/3" />
                  <span className="skeleton block h-3.5 w-1/2" />
                </div>
              ) : livePreview.length === 0 ? (
                <p className="mt-2 text-[13px] text-ink-2">
                  실시간 검색 결과가 없어요. 검증한 큐레이션 장소로 코스를 만들어요.
                </p>
              ) : (
                <ul className="mt-2 max-h-40 space-y-1.5 overflow-auto text-[13px] text-ink-2">
                  {livePreview.slice(0, 8).map((p) => (
                    <li key={p.id} className="flex gap-2">
                      <HotSpringIcon className="mt-[2px] h-3.5 w-3.5 shrink-0 text-brand" />
                      <span>
                        <span className="font-medium text-ink">{p.name}</span>
                        {p.address ? ` ${p.address}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Section>

        <Section
          title="여행 모드"
          help={
            regionData?.onsenDistrict ? (
              <span className="inline-flex items-center gap-1 font-medium text-brand-deep">
                <HotSpringIcon className="h-4 w-4" />이 지역은 온천 지구예요. 온천 중심 모드를 추천해요.
              </span>
            ) : undefined
          }
        >
          <div className="segmented grid-cols-2" role="group" aria-label="여행 모드">
            <button type="button" onClick={() => setOnsenFocus(false)} className="seg" aria-pressed={!onsenFocus}>
              사우나·온천 혼합
            </button>
            <button type="button" onClick={() => setOnsenFocus(true)} className="seg" aria-pressed={onsenFocus}>
              온천 중심
            </button>
          </div>
        </Section>

        {footer(
          <button type="button" className="btn-primary flex-1" onClick={() => goToStep(2)}>
            다음: 사우나 고르기
            <ArrowRightIcon className="h-4 w-4" />
          </button>,
        )}
      </section>
    );
  } else if (step === 2) {
    body = (
      <section className="enter pt-6" aria-label="2단계 사우나 고르기">
        <div className="px-5 sm:px-6">
          <h2 className="text-[18px] font-bold text-ink">{regionData?.name} 사우나·온천</h2>
          <p className="mt-1 text-[14px] leading-relaxed text-ink-2">
            고른 곳이 코스의 중심이 돼요. 고르지 않고 넘어가면 알아서 추천해요.
          </p>
        </div>
        <div className="mt-4">
          <PlaceList
            region={regionData!}
            tab={tab}
            onTab={setTab}
            selectedId={anchorSaunaId}
            onSelect={(p: Place) => setAnchorSaunaId(p.id)}
          />
        </div>
        {footer(
          <>
            {backButton(1)}
            <button type="button" className="btn-primary flex-1" onClick={() => goToStep(3)}>
              {anchorSauna ? "선택한 사우나로" : "추천 받기"}
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          </>,
          false,
        )}
      </section>
    );
  } else {
    body = (
      <section className="enter space-y-7 px-5 pt-6 sm:px-6" aria-label="3단계 부가 옵션">
        {anchorSauna && (
          <p className="flex items-center gap-2 rounded-card bg-brand-soft px-4 py-3 text-[14px] text-ink">
            <HotSpringIcon className="h-4 w-4 shrink-0 text-brand" />
            <span>
              <span className="font-semibold">{anchorSauna.name}</span>을(를) 축으로 코스를 짜요
            </span>
          </p>
        )}

        <Section
          title="어떤 쉼이 필요한가요"
          help="고르면 기간·취향·여행 모드가 한 번에 맞춰져요. 아래에서 더 바꿀 수 있어요."
        >
          <div className="divide-y divide-line overflow-hidden rounded-card border border-line">
            {SCENES.map((scene) => {
              const active = days === scene.days && onsenFocus === scene.onsenFocus && sameSet(prefs, scene.prefs);
              return (
                <button
                  key={scene.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setDays(scene.days);
                    setPrefs(scene.prefs);
                    setOnsenFocus(scene.onsenFocus);
                  }}
                  className={`flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 ${
                    active ? "bg-brand-soft/60" : "hover:bg-sunken"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${
                      active ? "border-brand bg-brand" : "border-line-strong bg-surface"
                    }`}
                  >
                    {active && <span className="h-2 w-2 rounded-full bg-white" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-ink">{scene.title}</span>
                    <span className="block text-[13px] leading-snug text-ink-2">{scene.description}</span>
                  </span>
                  <span className="hidden shrink-0 text-right text-[12px] text-ink-3 sm:block">{scene.hint}</span>
                </button>
              );
            })}
          </div>
        </Section>

        <Section title="기간">
          <div className="segmented grid-cols-4" role="group" aria-label="기간">
            {[1, 2, 3, 4].map((d) => (
              <button key={d} type="button" onClick={() => setDays(d)} className="seg tnum" aria-pressed={days === d}>
                {d}일
              </button>
            ))}
          </div>
        </Section>

        <Section title="취향" help="여러 개 고를 수 있어요">
          <div className="flex flex-wrap gap-2">
            {PREFS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => togglePref(p.id)}
                className="chip"
                aria-pressed={prefs.includes(p.id)}
              >
                {prefs.includes(p.id) && <CheckIcon className="h-3.5 w-3.5" />}
                {p.label}
              </button>
            ))}
          </div>
        </Section>

        <Section title="숙소">
          <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-card border border-line px-4 text-[15px] text-ink hover:bg-sunken">
            <input
              type="checkbox"
              checked={includeLodging}
              onChange={(e) => setIncludeLodging(e.target.checked)}
              className="h-5 w-5 shrink-0"
            />
            <span>
              온천·사우나를 갖춘 숙소도 코스에 넣기
              <span className="block text-[13px] text-ink-3">2일 이상이면 이 옵션과 관계없이 숙소를 넣어요</span>
            </span>
          </label>
        </Section>

        <Section title="특이사항">
          <textarea
            className="field min-h-[96px] resize-y"
            placeholder="예: 겨울 방문, 차 없음, 아이 동반"
            value={note}
            maxLength={NOTE_MAX}
            onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
            aria-label="특이사항"
            aria-describedby="note-count"
          />
          <p id="note-count" className="tnum -mt-1 text-right text-[12px] text-ink-3">
            {note.length} / {NOTE_MAX}
          </p>
        </Section>

        {footer(
          <>
            {backButton(2)}
            <button type="button" className="btn-primary flex-1" onClick={submit} disabled={loading}>
              코스 만들기
            </button>
          </>,
        )}
      </section>
    );
  }

  return (
    <div ref={topRef} className="planner scroll-mt-[var(--header-h)]">
      <div className="planner-head">{intro}</div>

      <div className="planner-map">
        <div className="relative mt-5 h-[260px] sm:h-[340px] lg:sticky lg:top-[var(--header-h)] lg:mt-0 lg:h-[calc(100dvh-var(--header-h))]">
          {mapNode}
        </div>
      </div>

      <div className="planner-body">
        {error && (
          <div
            className="mx-5 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-card border border-brand/30 bg-brand-soft px-4 py-3 sm:mx-6"
            role="alert"
          >
            <p className="text-[14px] font-medium text-ink">{error}</p>
            <button type="button" onClick={submit} className="btn-secondary min-h-[40px] bg-surface">
              <RefreshIcon className="h-4 w-4" />
              다시 시도
            </button>
          </div>
        )}
        {body}
      </div>
    </div>
  );
}
