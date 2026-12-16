"use client";

import { useState, useEffect, useRef } from "react";
import type { PlannerInput, Preference, Place } from "@/data/schema";
import { getRegion } from "@/data/seed";
import { getSigungus, type Sigungu } from "@/data/sigungu";
import { shareUrl } from "@/data/share";
import { ALL_REGIONS, NOTE_MAX, REGION_LABELS } from "@/data/schema";
import { CourseView } from "./CourseView";
import { CourseSkeleton } from "./CourseSkeleton";
import { SaunaMap } from "./SaunaMap";
import { RegionMapPicker } from "./RegionMapPicker";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, HotSpringIcon, LinkIcon, RefreshIcon } from "./Icons";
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
 * 어떤 쉼이 필요한가요 — 기간·취향·여행 모드를 한 번에 정하는 장면.
 * (예전에는 첫 화면의 장식 카드였고 "이 결로 코스 짜기"를 눌러도 아무 값도 바뀌지 않았다.)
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
    description: "이동을 줄이고 실내 휴식을 중심에 둡니다.",
    hint: "당일 · 조용한",
    days: 1,
    prefs: ["quiet"],
    onsenFocus: false,
  },
  {
    id: "nature",
    title: "자연의 온도",
    description: "노천탕과 산책을 하루의 축으로 삼습니다.",
    hint: "1박 이상 · 야외온천 · 온천 중심",
    days: 2,
    prefs: ["outdoor_spa"],
    onsenFocus: true,
  },
  {
    id: "together",
    title: "함께 쉬는 시간",
    description: "동행의 속도에 맞춰 간격을 넉넉히 둡니다.",
    hint: "1박 이상 · 가족",
    days: 2,
    prefs: ["family"],
    onsenFocus: false,
  },
];

const STEPS = [
  { n: 1, short: "지역", full: "지역" },
  { n: 2, short: "사우나", full: "사우나 고르기" },
  { n: 3, short: "옵션", full: "부가 옵션" },
] as const;

type Step = 1 | 2 | 3;

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

function StepHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="font-display text-[20px] font-bold leading-snug text-ink">{children}</h3>;
}

export function PlannerForm({ initialInput, autoSubmit }: { initialInput?: PlannerInput | null; autoSubmit?: boolean }) {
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
  const [loading, setLoading] = useState(false);
  const [course, setCourse] = useState<Course | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [livePreview, setLivePreview] = useState<any[]>([]);
  const [livePreviewLoading, setLivePreviewLoading] = useState(false);
  const [share, setShare] = useState<{ url: string; copied: boolean } | null>(null);
  const livePreviewSeq = useRef(0);
  const topRef = useRef<HTMLDivElement>(null);

  const regionData = getRegion(region);
  const anchorSauna = regionData?.places.find((p) => p.id === anchorSaunaId);
  const sigunguList = getSigungus(region);
  const sigunguLabel = sigungu ? sigunguList.find((s) => s.id === sigungu)?.fullName : undefined;
  const prefLabels = prefs.map((p) => PREFS.find((x) => x.id === p)?.label).filter(Boolean);

  // 단계가 바뀌거나 코스가 도착했는데 폼 머리가 화면 위로 지나가 있으면 다시 보여 준다.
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
        setError(j.error ?? "요청이 처리되지 않았어요");
        return;
      }
      setCourse(await res.json());
      revealTop();
    } catch {
      setError("네트워크에 연결하지 못했어요");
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
    // 실시간 사우나 미리보기 (키 없으면 빈 목록)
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
    // 손으로 쿼리를 조립하면 한글 시군구 id("busan-중구")가 인코딩되지 않는다.
    // 직렬화 규칙은 share.ts 한 곳에만 두고 여기서는 그대로 쓴다.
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

  const summaryRows: { label: string; value: string }[] = [
    { label: "지역", value: `${REGION_LABELS[region]}${sigunguLabel ? ` ${sigunguLabel.replace(/^\S+\s/, "")}` : ""}` },
    { label: "중심 사우나", value: anchorSauna ? anchorSauna.name : "고르지 않음 (자동 추천)" },
    { label: "여행 모드", value: onsenFocus ? "온천 중심" : "사우나·온천 혼합" },
    { label: "기간", value: `${days}일` },
    { label: "취향", value: prefLabels.length ? prefLabels.join(", ") : "고르지 않음" },
    { label: "숙소", value: includeLodging ? "코스에 포함" : "포함하지 않음" },
  ];

  if (course) {
    return (
      <div
        ref={topRef}
        className="scroll-mt-[calc(var(--header-h)+16px)] lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8"
      >
        <div className="min-w-0 max-w-3xl">
          <CourseView course={course} onRetry={submit} loading={loading} />
        </div>

        {/* 코스를 들고 나가는 곳 — 넓은 화면에선 오른쪽에 붙어 있고, 좁은 화면에선 코스 아래 */}
        <aside className="mt-5 lg:sticky lg:top-[calc(var(--header-h)+16px)] lg:mt-0" aria-label="코스 공유와 다시 짜기">
          <div className="ticket overflow-hidden">
            <div className="on-issue bg-issue px-5 py-3 text-white">
              <h3 className="font-display text-[17px] font-bold">이 코스 가져가기</h3>
            </div>
            <div className="space-y-2.5 p-5">
              <button type="button" className="btn-primary w-full" onClick={copyShare}>
                <LinkIcon className="h-4 w-4" />
                코스 공유 URL 복사
              </button>
              <button
                type="button"
                className="btn-quiet w-full"
                onClick={() => {
                  setCourse(null);
                  setShare(null);
                  goToStep(2);
                }}
              >
                <RefreshIcon className="h-4 w-4" />
                다른 사우나로 다시 짜기
              </button>
              <div aria-live="polite">
                {share && (
                  <div className="space-y-2 pt-1">
                    <p className="flex items-start gap-1.5 text-[13px] font-semibold leading-snug text-ink">
                      {share.copied ? (
                        <>
                          <CheckIcon className="mt-[1px] h-4 w-4 shrink-0 text-sight" />
                          링크를 복사했어요. 열면 같은 조건으로 코스가 다시 만들어집니다.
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
                      className="field tnum text-[13px] text-ink-2"
                    />
                  </div>
                )}
              </div>
            </div>
            <dl className="perf divide-y divide-rule px-5 pb-2 pt-2">
              {summaryRows.map((r) => (
                <div key={r.label} className="flex justify-between gap-3 py-2 text-[13px]">
                  <dt className="shrink-0 font-bold text-ink-2">{r.label}</dt>
                  <dd className="text-right font-semibold text-ink">{r.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </aside>
      </div>
    );
  }

  return (
    <div
      ref={topRef}
      className="scroll-mt-[calc(var(--header-h)+16px)] lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8"
    >
      <div className="min-w-0">
        {/* 단계 띠 — 스크롤해도 헤더 아래에 붙어 지금 어느 단계인지 보인다.
            이미 지났던 단계는 눌러서 바로 이동한다. */}
        <nav
          aria-label="코스 만들기 단계"
          className="sticky top-[var(--header-h)] z-20 -mx-4 mb-4 border-b border-rule bg-ground/95 px-4 pb-2 pt-2 sm:mx-0 sm:px-0"
        >
          <ol className="grid grid-cols-3 gap-1.5">
            {STEPS.map(({ n, short, full }) => {
              const reachable = n <= maxStepReached;
              const active = step === n;
              return (
                <li key={n}>
                  <button
                    type="button"
                    disabled={!reachable}
                    onClick={() => goToStep(n as Step)}
                    aria-current={active ? "step" : undefined}
                    className={`flex min-h-[44px] w-full items-center gap-2 border-b-[3px] px-1 text-left text-[14px] font-bold transition-colors ${
                      active
                        ? "border-issue text-issue"
                        : reachable
                          ? "border-rule-strong text-ink hover:border-issue hover:text-issue"
                          : "cursor-not-allowed border-rule text-ink-2/70"
                    }`}
                  >
                    <span
                      className={`tnum grid h-6 w-6 shrink-0 place-items-center rounded-full font-num text-[14px] ${
                        active ? "bg-issue text-white" : reachable ? "bg-issue-soft text-issue" : "bg-rule text-ink-2"
                      }`}
                    >
                      {n < step ? <CheckIcon className="h-3.5 w-3.5" /> : n}
                    </span>
                    <span className="truncate sm:hidden">{short}</span>
                    <span className="hidden truncate sm:inline">{full}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          {/* 좁은 화면에는 오른쪽 요약 패널이 없으므로 한 줄로 */}
          <p className="mt-1.5 truncate text-[12px] text-ink-2 lg:hidden">
            {REGION_LABELS[region]}
            {sigunguLabel ? ` ${sigunguLabel.replace(/^\S+\s/, "")}` : ""} · {anchorSauna ? anchorSauna.name : "사우나 자동 추천"} ·{" "}
            {days}일{prefLabels.length ? ` · ${prefLabels.join(", ")}` : ""}
          </p>
        </nav>

        {step === 1 && (
          <section className="ticket step-in space-y-7 p-5 sm:p-6" aria-label="1단계 지역">
            <div className="space-y-2.5">
              <StepHeading>지역</StepHeading>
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
            </div>

            <div className="space-y-3">
              <StepHeading>세부 지역 (시군구)</StepHeading>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMapMode("dropdown")}
                  className="seg"
                  aria-pressed={mapMode === "dropdown"}
                >
                  드롭다운에서 선택
                </button>
                <button
                  type="button"
                  onClick={() => setMapMode("nationwide")}
                  className="seg"
                  aria-pressed={mapMode === "nationwide"}
                >
                  지도에서 직접 선택
                </button>
              </div>

              {mapMode === "dropdown" ? (
                <>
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
                  <RegionMapPicker region={region} selectedId={sigungu} onSelect={onSigunguSelect} />
                </>
              ) : (
                <RegionMapPicker mode="nationwide" selectedId={sigungu} onSelect={onSigunguSelect} />
              )}

              {sigungu && (
                <div className="rounded border border-rule bg-ground/70 px-3.5 py-3" aria-live="polite">
                  <p className="text-[13px] font-bold text-ink">
                    {sigunguLabel ?? "선택한 세부 지역"} 근처 사우나 (카카오 실시간 검색)
                  </p>
                  {livePreviewLoading ? (
                    <p className="mt-1 text-[13px] text-ink-2">불러오는 중…</p>
                  ) : livePreview.length === 0 ? (
                    <p className="mt-1 text-[13px] text-ink-2">
                      실시간 검색 결과가 없어요. 검증한 큐레이션 장소로 코스를 만듭니다.
                    </p>
                  ) : (
                    <ul className="mt-1.5 max-h-36 space-y-1 overflow-auto text-[13px] text-ink-2">
                      {livePreview.slice(0, 8).map((p) => (
                        <li key={p.id} className="flex gap-1.5">
                          <HotSpringIcon className="mt-[2px] h-3.5 w-3.5 shrink-0 text-heat" />
                          <span>
                            <b className="font-semibold text-ink">{p.name}</b>
                            {p.address ? ` · ${p.address}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <StepHeading>여행 모드</StepHeading>
              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" onClick={() => setOnsenFocus(false)} className="seg" aria-pressed={!onsenFocus}>
                  일반 (사우나/온천 혼합)
                </button>
                <button type="button" onClick={() => setOnsenFocus(true)} className="seg" aria-pressed={onsenFocus}>
                  온천 중심
                </button>
              </div>
              {regionData?.onsenDistrict && (
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-heat">
                  <HotSpringIcon className="h-4 w-4" />
                  이 지역은 온천 지구예요. 온천 중심 모드를 추천해요.
                </p>
              )}
            </div>

            <button type="button" className="btn-primary w-full" onClick={() => goToStep(2)}>
              다음: 사우나 고르기 →
            </button>
          </section>
        )}

        {step === 2 && (
          <section className="ticket step-in space-y-4 p-5 sm:p-6" aria-label="2단계 사우나 고르기">
            <div className="space-y-1.5">
              <StepHeading>사우나·온천 지도 ({regionData?.name})</StepHeading>
              <p className="text-[14px] leading-relaxed text-ink-2">
                가고 싶은 사우나·온천을 고르면 그곳이 코스의 중심이 돼요. 고르지 않고 넘어가면 알아서 추천해요.
              </p>
            </div>
            <SaunaMap region={regionData!} selectedId={anchorSaunaId} onSelect={(p: Place) => setAnchorSaunaId(p.id)} />
            <div className="sticky bottom-0 -mx-5 flex gap-2 border-t border-rule bg-stock/95 px-5 py-3 sm:-mx-6 sm:px-6">
              <button type="button" className="btn-quiet" onClick={() => goToStep(1)}>
                <ArrowLeftIcon className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">이전</span>
              </button>
              <button type="button" className="btn-primary flex-1" onClick={() => goToStep(3)}>
                {anchorSauna ? "선택한 사우나로 →" : "추천 받기 →"}
              </button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="ticket step-in space-y-7 p-5 sm:p-6" aria-label="3단계 부가 옵션">
            {anchorSauna && (
              <p className="flex items-center gap-2 rounded bg-heat-soft px-3.5 py-2.5 text-[14px] text-ink">
                <HotSpringIcon className="h-4 w-4 shrink-0 text-heat" />
                <span>
                  <b className="font-bold">{anchorSauna.name}</b> — 이곳을 축으로 코스를 짜요.
                </span>
              </p>
            )}

            <div className="space-y-2.5">
              <StepHeading>어떤 쉼이 필요한가요?</StepHeading>
              <p className="text-[14px] text-ink-2">장면을 고르면 기간·취향·여행 모드가 한 번에 맞춰져요. 아래에서 더 바꿀 수 있어요.</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {SCENES.map((scene) => {
                  const active =
                    days === scene.days && onsenFocus === scene.onsenFocus && sameSet(prefs, scene.prefs);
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
                      className={`flex min-h-[44px] flex-col items-start gap-1 rounded border px-3.5 py-3 text-left transition-colors ${
                        active
                          ? "border-issue bg-issue-soft"
                          : "border-rule-strong bg-stock hover:border-issue"
                      }`}
                    >
                      <span className="font-display text-[17px] font-bold text-ink">{scene.title}</span>
                      <span className="text-[13px] leading-snug text-ink-2">{scene.description}</span>
                      <span className="text-[12px] font-bold text-issue">{scene.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <StepHeading>기간</StepHeading>
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((d) => (
                  <button key={d} type="button" onClick={() => setDays(d)} className="seg" aria-pressed={days === d}>
                    {d}일
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <StepHeading>취향 (여러 개 선택)</StepHeading>
              <div className="flex flex-wrap gap-1.5">
                {PREFS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePref(p.id)}
                    className="seg"
                    aria-pressed={prefs.includes(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <StepHeading>숙소 추천</StepHeading>
              <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded border border-rule-strong bg-stock px-3.5 text-[15px] text-ink">
                <input
                  type="checkbox"
                  checked={includeLodging}
                  onChange={(e) => setIncludeLodging(e.target.checked)}
                  className="h-5 w-5"
                />
                온천·사우나를 갖춘 숙소도 코스에 포함
              </label>
              <p className="text-[13px] text-ink-2">2일차부터는 이 옵션과 관계없이 숙소를 넣어요.</p>
            </div>

            <div className="space-y-2.5">
              <StepHeading>특이사항</StepHeading>
              <textarea
                className="field min-h-[88px] resize-y"
                placeholder="예: 겨울 방문, 차 없음, 아이 동반"
                value={note}
                maxLength={NOTE_MAX}
                onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
                aria-label="특이사항"
                aria-describedby="note-count"
              />
              <p id="note-count" className="tnum text-right text-[12px] text-ink-2">
                {note.length} / {NOTE_MAX}
              </p>
            </div>

            <div className="flex gap-2 border-t border-rule pt-5">
              <button type="button" className="btn-quiet" onClick={() => goToStep(2)}>
                <ArrowLeftIcon className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">이전</span>
              </button>
              <button type="button" className="btn-primary flex-1" onClick={submit} disabled={loading}>
                {loading ? "코스를 짜고 있어요…" : "코스 만들기"}
                {!loading && <ArrowRightIcon className="h-4 w-4" />}
              </button>
            </div>
          </section>
        )}

        {error && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded border border-heat/40 bg-heat-soft px-4 py-3" role="alert">
            <p className="text-[14px] font-semibold text-ink">코스를 받지 못했어요: {error}</p>
            <button type="button" onClick={submit} className="btn-quiet">
              <RefreshIcon className="h-4 w-4" />
              다시 시도
            </button>
          </div>
        )}
        {loading && (
          <div className="mt-4">
            <CourseSkeleton />
          </div>
        )}
      </div>

      {/* 데스크탑 전용 — 지금까지 고른 내용을 스크롤 없이 확인하는 발권 미리보기 */}
      <aside className="sticky top-[calc(var(--header-h)+16px)] hidden lg:block" aria-label="고른 내용 요약">
        <div className="ticket overflow-hidden">
          <div className="on-issue flex items-baseline justify-between bg-issue px-5 py-3 text-white">
            <h3 className="font-display text-[17px] font-bold">고른 내용</h3>
            <span className="tnum font-num text-[15px] font-semibold">{step} / 3</span>
          </div>
          <dl className="divide-y divide-rule px-5">
            {summaryRows.map((r) => (
              <div key={r.label} className="py-2.5">
                <dt className="text-[12px] font-bold text-ink-2">{r.label}</dt>
                <dd className="mt-0.5 text-[15px] font-semibold text-ink">{r.value}</dd>
              </div>
            ))}
          </dl>
          <div className="perf mx-0 mt-1 px-5 pb-4 pt-3 text-[12px] leading-relaxed text-ink-2">
            하루 한 번 고온욕, 입욕 전후 여유 시간, 수분 500ml가 기본으로 들어가요.
          </div>
        </div>
      </aside>
    </div>
  );
}
