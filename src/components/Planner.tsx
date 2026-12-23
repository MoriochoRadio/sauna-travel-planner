"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createAtlas } from "@/ai/plan";
import type { CourseResult } from "@/ai/course.schema";
import { unpackPlaces, type PackedPlaces } from "@/data/client";
import { NOTE_MAX, REGION_LABELS } from "@/data/constants";
import type { Place, PlannerInput } from "@/data/schema";
import { decodeInputFromQuery, encodeInputToQuery, shareUrl } from "@/data/share";
import { findSigunguById, getSigungus } from "@/data/sigungu";
import { DEFAULT_FILTERS, inputFor, listBaths, type Filters } from "@/lib/bath-list";
import { formatDateShort, todayInKorea, upcomingSaturday } from "@/lib/calendar";
import { placeTypeLabel } from "@/lib/places";
import { readSaved, toggleSaved, type SavedCourse } from "@/lib/saved";
import { BathRowItem, type RowModel } from "./BathList";
import { CoursePanel } from "./CoursePanel";
import { FilterBar } from "./FilterBar";
import { BookmarkIcon, ChevronDownIcon, CloseIcon, ListIcon, MapIcon } from "./Icons";
import { MapEmbed, type MapPoint } from "./MapEmbed";
import { RegionMapPicker } from "./RegionMapPicker";
import { useDetails } from "./use-details";
import { coursePoints, courseTitle, resolveCourse } from "./course-model";

const FILTER_KEY = "sauna-planner:filter:v1";
const FIRST = 3; // 처음에는 화면을 채울 만큼만 그리고, 내려가면 PAGE까지 늘린다
const PAGE = 18;

type CourseState =
  | { status: "ready"; input: PlannerInput; course: CourseResult }
  | { status: "loading"; input: PlannerInput }
  | { status: "error"; input: PlannerInput };

function readFilters(): Partial<Filters> {
  try {
    const f = JSON.parse(sessionStorage.getItem(FILTER_KEY) ?? "{}");
    return f && typeof f === "object" ? f : {};
  } catch {
    return {};
  }
}

const filtersFrom = (i: PlannerInput): Partial<Filters> => ({
  region: i.region,
  sigungu: i.sigungu,
  date: i.date,
  days: i.days,
  preferences: i.preferences,
  onsenFocus: i.onsenFocus,
  includeLodging: i.includeLodging,
  note: i.note ?? "",
});

export function Planner({ places }: { places: PackedPlaces }) {
  const atlas = useMemo(() => createAtlas(unpackPlaces(places)), [places]);
  const [today, setToday] = useState<string>();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [state, setState] = useState<CourseState | null>(null);
  const [saved, setSaved] = useState<SavedCourse[]>([]);
  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  const [nearState, setNearState] = useState<"off" | "asking" | "on">("off");
  const [notice, setNotice] = useState("");
  const [limit, setLimit] = useState(FIRST);
  const [hover, setHover] = useState<string>();
  const [picked, setPicked] = useState<string>();
  const [mapOn, setMapOn] = useState(false);
  const [areaPicker, setAreaPicker] = useState(false);
  const [more, setMore] = useState(false);
  const [live, setLive] = useState<Place[]>([]);
  const [activeDay, setActiveDay] = useState(1);
  const [selectedStop, setSelectedStop] = useState<string>();
  const [share, setShare] = useState<"idle" | "copied" | "manual">("idle");
  const fromList = useRef(false);
  const listScroll = useRef(0);
  const request = useRef(0);
  const details = useDetails(state !== null);

  /* ── 코스 열기 ─────────────────────────────────────────── */
  const show = useCallback(async (input: PlannerInput) => {
    const id = ++request.current;
    setShare("idle");
    setSelectedStop(undefined);
    setActiveDay((d) => Math.min(d, input.days));
    // 실시간 검색으로만 아는 동네일 때만 서버에 묻는다. 나머지는 브라우저가 바로 계산한다
    if (!input.sigungu || atlas.find(input.anchorSaunaId)) {
      setState({ status: "ready", input, course: atlas.plan(input) });
      return;
    }
    setState({ status: "loading", input });
    try {
      const res = await fetch("/api/course", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error(String(res.status));
      const course = (await res.json()) as CourseResult;
      if (id === request.current) setState({ status: "ready", input, course });
    } catch {
      if (id === request.current) setState({ status: "error", input });
    }
  }, [atlas]);

  const open = useCallback(
    (input: PlannerInput) => {
      listScroll.current = window.scrollY;
      fromList.current = true;
      window.history.pushState(null, "", `/?${encodeInputToQuery(input)}`);
      setMapOn(false);
      setActiveDay(1);
      void show(input);
      window.scrollTo(0, 0);
    },
    [show],
  );

  const change = useCallback(
    (input: PlannerInput) => {
      window.history.replaceState(null, "", `/?${encodeInputToQuery(input)}`);
      void show(input);
    },
    [show],
  );

  const closeCourse = useCallback(() => {
    request.current++;
    setState(null);
    setHover(undefined);
    requestAnimationFrame(() => window.scrollTo(0, listScroll.current));
  }, []);

  const back = () => {
    if (fromList.current) window.history.back();
    else {
      window.history.pushState(null, "", "/");
      closeCourse();
    }
  };

  /* ── 처음 열 때: 주소 → 코스, 아니면 이번 토요일 목록 ───────── */
  useEffect(() => {
    delete document.documentElement.dataset.course;
    const t = todayInKorea();
    setToday(t);
    setSaved(readSaved(window.localStorage));
    const params = new URLSearchParams(window.location.search);
    const decoded = decodeInputFromQuery(window.location.search.slice(1));
    const kept = readFilters();
    const date = kept.date && kept.date >= t ? kept.date : upcomingSaturday(t);
    if (decoded) {
      const base = { ...DEFAULT_FILTERS, ...filtersFrom(decoded) };
      setFilters({ ...base, date: decoded.date ?? date });
      if (decoded.sigungu || decoded.note || !decoded.includeLodging) setMore(true);
      if (params.get("auto") !== "0") void show(decoded);
    } else {
      setFilters({ ...DEFAULT_FILTERS, ...kept, date });
    }
  }, [show]);

  useEffect(() => {
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      const decoded = decodeInputFromQuery(window.location.search.slice(1));
      if (decoded && params.get("auto") !== "0") {
        fromList.current = true;
        void show(decoded);
      } else closeCourse();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [show, closeCourse]);

  useEffect(() => {
    if (!today) return;
    try {
      sessionStorage.setItem(FILTER_KEY, JSON.stringify(filters));
    } catch {
      /* 저장 공간이 막혀 있어도 쓰는 데는 지장이 없다 */
    }
  }, [filters, today]);

  const courseInput = state?.input;
  useEffect(() => {
    document.title = courseInput ? `${courseTitle(courseInput)} - 사우나 여행 코스 메이커` : "사우나 여행 코스 메이커";
  }, [courseInput]);

  /* ── 세부 지역의 실시간 탕 ───────────────────────────────── */
  const area = filters.sigungu ? findSigunguById(filters.sigungu) : undefined;
  useEffect(() => {
    setLive([]);
    if (!area) return;
    const ctl = new AbortController();
    fetch(`/api/places?${new URLSearchParams({ region: area.region, sigungu: area.id })}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : { places: [] }))
      .then((j: { places?: Place[] }) => {
        const names = new Set(atlas.places.map((p) => p.name.replace(/\s+/g, "")));
        setLive(
          (j.places ?? []).filter((p) => ["sauna", "jjimjilbang", "spa"].includes(p.type) && !names.has(p.name.replace(/\s+/g, ""))),
        );
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [area, atlas]);

  /* ── 목록 ───────────────────────────────────────────────── */
  const patch = useCallback((p: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...p }));
    setLimit(FIRST);
    setPicked(undefined);
    if (p.region) {
      setNear(null);
      setNearState("off");
    }
  }, []);

  const baths = useMemo(() => listBaths(atlas, filters, near ?? undefined), [atlas, filters, near]);
  const visible = state ? [] : baths.slice(0, limit);
  const rows: RowModel[] = useMemo(
    () =>
      state
        ? []
        : baths.slice(0, limit).map((r, i) => ({
            no: String(i + 1),
            bath: r.bath,
            visit: r.visit,
            km: r.km,
            days: resolveCourse(atlas.plan(inputFor(filters, r.region, r.bath.id))),
          })),
    [atlas, baths, limit, filters, state],
  );
  // 목록 끝이 가까워지면 한 번 더 채운다. 그 뒤로는 "더 보기" 단추로만 늘린다
  const listEnd = useRef<HTMLDivElement>(null);
  const short = !state && limit === FIRST && baths.length > FIRST;
  useEffect(() => {
    const el = listEnd.current;
    if (!short || !el) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setLimit(PAGE), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [short]);
  const openBath = useCallback(
    (id: string) => {
      const row = baths.find((r) => r.bath.id === id);
      if (row) open(inputFor(filters, row.region, id));
    },
    [baths, filters, open],
  );

  const askNear = () => {
    if (nearState === "on") {
      setNear(null);
      setNearState("off");
      return;
    }
    if (!navigator.geolocation) {
      setNotice("이 브라우저에서는 위치를 쓸 수 없어요. 지역을 골라 주세요.");
      return;
    }
    setNearState("asking");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNear({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setNearState("on");
        setNotice("");
        setFilters((f) => ({ ...f, region: "all", sigungu: undefined }));
      },
      () => {
        setNearState("off");
        setNotice("위치를 받지 못했어요. 지역을 골라 주세요.");
      },
      { timeout: 8000, maximumAge: 600_000 },
    );
  };

  /* ── 저장 · 공유 ────────────────────────────────────────── */
  const query = courseInput ? encodeInputToQuery(courseInput) : "";
  const isSaved = saved.some((s) => s.q === query);
  const save = () => {
    if (state?.status !== "ready") return;
    const next = toggleSaved(window.localStorage, {
      q: query,
      title: state.course.days[0]?.stops[0]?.title ?? "",
      sub: [courseTitle(state.input), state.input.date ? formatDateShort(state.input.date) : ""].filter(Boolean).join(" · "),
      at: new Date().toISOString(),
    });
    if (next) setSaved(next);
    else setNotice("이 브라우저가 저장을 막아 두어 저장하지 못했어요.");
  };
  const url = courseInput && typeof window !== "undefined" ? shareUrl(window.location.origin, courseInput) : "";
  const doShare = async () => {
    // 전화기에서는 공유 창, 그 밖에는 주소 복사
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: document.title, url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShare("copied");
    } catch {
      setShare("manual");
    }
  };

  /* ── 지도 ───────────────────────────────────────────────── */
  const resolved = useMemo(() => (state?.status === "ready" ? resolveCourse(state.course) : []), [state]);
  const pool = useMemo(
    () => (state?.status === "ready" ? [...atlas.places, ...(state.course.places ?? []).filter((p) => !atlas.find(p.id))] : atlas.places),
    [atlas, state],
  );
  const points: MapPoint[] = useMemo(() => {
    if (state) return coursePoints(resolved, activeDay);
    return baths.map((r, i) => ({
      id: r.bath.id,
      label: String(i + 1),
      name: r.bath.name,
      kind: r.visit === "closed" ? undefined : ("bath" as const),
      lat: r.bath.lat,
      lng: r.bath.lng,
      mini: i >= limit || (filters.region === "all" && !near),
    }));
  }, [state, resolved, activeDay, baths, limit, filters.region, near]);

  const pickedRow = picked ? baths.find((r) => r.bath.id === picked) : undefined;
  const sigungus = useMemo(() => (filters.region === "all" ? [] : getSigungus(filters.region)), [filters.region]);
  const anyCondition =
    filters.preferences.length > 0 || filters.onsenFocus || !!filters.sigungu || !!filters.note || !filters.includeLodging;

  return (
    <div className={`planner ${state ? "planner--course" : "planner--list"}`} data-map={mapOn || areaPicker ? "on" : undefined}>
      <div className="planner-body">
        {state ? (
          state.status === "ready" ? (
            <CoursePanel
              input={state.input}
              course={state.course}
              resolved={resolved}
              pool={pool}
              details={details}
              activeDay={activeDay}
              selectedId={selectedStop}
              saved={isSaved}
              minDate={today}
              onBack={back}
              onChange={change}
              onActiveDay={setActiveDay}
              onSelect={(id, day) => {
                setSelectedStop(id);
                setActiveDay(day);
              }}
              onHover={setHover}
              onSave={save}
              onShare={doShare}
              shareState={share}
              shareUrl={url}
            />
          ) : (
            <div className="px-4 py-6 sm:px-6">
              {state.status === "loading" ? (
                <CourseWaiting />
              ) : (
                <div role="alert">
                  <p className="text-[17px] font-semibold text-ink">코스를 받아 오지 못했어요</p>
                  <p className="mt-1 text-[15px] text-ink-2">
                    동네 탕을 찾는 중에 연결이 끊겼어요. 다시 해 보거나, 등록된 탕으로 짠 코스를 먼저 볼 수 있어요.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" className="btn-primary" onClick={() => void show(state.input)}>
                      다시 시도
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        const next = { ...state.input };
                        delete next.sigungu;
                        delete next.anchorSaunaId;
                        change(next);
                      }}
                    >
                      등록된 탕으로 보기
                    </button>
                    <button type="button" className="btn-secondary" onClick={back}>
                      목록으로
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        ) : (
          <>
            <div className="planner-filters px-4 pb-3 pt-4 sm:px-6">
              <h1 className="text-[20px] font-bold leading-snug tracking-[-0.02em] text-ink">
                탕 하나 고르면 하루 코스가 나와요
              </h1>
              <div className="mt-3">
                <FilterBar filters={filters} onChange={patch} minDate={today} near={nearState} onNear={askNear} />
              </div>
              <button
                type="button"
                className="action-link -ml-2 mt-1 min-h-[44px] sm:min-h-[44px]"
                aria-expanded={more}
                aria-controls="more-filters"
                onClick={() => setMore((v) => !v)}
              >
                세부 지역 · 숙소 · 메모
                <ChevronDownIcon className={`h-4 w-4 transition-transform duration-150 ${more ? "rotate-180" : ""}`} />
              </button>
              {more && (
                <div id="more-filters" className="space-y-3 rounded-ctl border border-line px-3.5 py-3">
                  <div className="flex flex-wrap gap-2">
                    {sigungus.length > 0 && (
                      <select
                        className="field min-h-[44px] flex-1 basis-[10rem] py-2 text-[14px]"
                        aria-label="세부 지역 선택"
                        value={filters.sigungu ?? ""}
                        onChange={(e) => patch({ sigungu: e.target.value || undefined })}
                      >
                        <option value="">{filters.region === "all" ? "" : REGION_LABELS[filters.region]} 전체</option>
                        {sigungus.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName}
                          </option>
                        ))}
                      </select>
                    )}
                    <button type="button" className="btn-secondary min-h-[44px] px-4 text-[14px]" onClick={() => setAreaPicker(true)}>
                      지도에서 동네 고르기
                    </button>
                  </div>
                  <label className="flex min-h-[44px] items-center gap-2.5 text-[14px] text-ink">
                    <input
                      type="checkbox"
                      className="h-5 w-5"
                      checked={filters.includeLodging}
                      onChange={(e) => patch({ includeLodging: e.target.checked })}
                    />
                    자고 가는 일정에 숙소도 넣기
                  </label>
                  <label className="block text-[14px] text-ink">
                    메모 <span className="text-ink-3">(공유하면 함께 보여요)</span>
                    <textarea
                      className="field mt-1 text-[14px]"
                      rows={2}
                      maxLength={NOTE_MAX}
                      placeholder="예: 부모님과 함께, 차 없음"
                      value={filters.note}
                      onChange={(e) => patch({ note: e.target.value })}
                    />
                  </label>
                </div>
              )}
              {notice && (
                <p role="status" className="mt-2 text-[14px] text-brand-deep">
                  {notice}
                </p>
              )}
            </div>

            {saved.length > 0 && (
              <section aria-labelledby="saved-heading" className="border-t border-line px-4 py-3 sm:px-6">
                <h2 id="saved-heading" className="text-[14px] font-semibold text-ink">
                  저장한 코스 <span className="tnum font-normal text-ink-3">{saved.length}</span>
                </h2>
                <ul>
                  {saved.map((s) => (
                    <li key={s.q} className="flex items-center gap-1">
                      <a
                        href={`/?${s.q}`}
                        className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 text-[14px] text-ink hover:underline hover:underline-offset-4"
                        onClick={(e) => {
                          const input = decodeInputFromQuery(s.q);
                          if (!input || e.metaKey || e.ctrlKey) return;
                          e.preventDefault();
                          open(input);
                        }}
                      >
                        <BookmarkIcon filled className="h-4 w-4 shrink-0 text-brand" />
                        <span className="truncate font-medium">{s.title}</span>
                        <span className="tnum shrink-0 text-[13px] text-ink-3">{s.sub}</span>
                      </a>
                      <button
                        type="button"
                        className="grid h-11 w-11 shrink-0 place-items-center text-ink-3 hover:text-ink"
                        aria-label={`${s.title} 저장 지우기`}
                        onClick={() => {
                          const next = toggleSaved(window.localStorage, s);
                          if (next) setSaved(next);
                        }}
                      >
                        <CloseIcon className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="list-heading" className="border-t border-line pb-24 lg:pb-6">
              <div className="flex items-baseline justify-between gap-3 px-4 pt-4 sm:px-6">
                <h2 id="list-heading" className="text-[15px] font-semibold text-ink">
                  {near ? "내 위치에서 가까운 탕" : area ? `${area.fullName}에서 가까운 탕` : `${filters.region === "all" ? "전국" : REGION_LABELS[filters.region]} 탕`}{" "}
                  <span className="tnum font-normal text-ink-3">{baths.length}곳</span>
                </h2>
                {anyCondition && (
                  <button
                    type="button"
                    className="action-link min-h-[44px] sm:min-h-[44px]"
                    onClick={() => patch({ preferences: [], onsenFocus: false, sigungu: undefined, note: "", includeLodging: true })}
                  >
                    조건 지우기
                  </button>
                )}
              </div>
              {baths.length === 0 ? (
                <div className="px-4 py-8 sm:px-6">
                  <p className="text-[15px] text-ink-2">이 조건에 맞는 탕이 없어요. 조건을 줄이거나 전국에서 찾아보세요.</p>
                  <button type="button" className="btn-secondary mt-3" onClick={() => patch({ region: "all", sigungu: undefined })}>
                    전국에서 보기
                  </button>
                </div>
              ) : (
                <ol aria-label="탕과 코스" className="mt-1">
                  {rows.map((r) => (
                    <BathRowItem key={r.bath.id} row={r} date={filters.date} selected={picked === r.bath.id} onOpen={openBath} onHover={setHover} />
                  ))}
                </ol>
              )}
              {baths.length > visible.length && (
                <div ref={listEnd} className="px-4 pt-4 sm:px-6">
                  <button type="button" className="btn-secondary w-full" onClick={() => setLimit((n) => n + PAGE)}>
                    탕 {baths.length - visible.length}곳 더 보기
                  </button>
                </div>
              )}
              {live.length > 0 && area && (
                <div className="mt-4 border-t border-line px-4 pt-4 sm:px-6">
                  <h2 className="text-[15px] font-semibold text-ink">{area.name}의 다른 탕</h2>
                  <p className="text-[13px] text-ink-3">카카오에서 지금 찾은 곳이에요. 여는 시간과 요금은 확인되지 않았어요.</p>
                  <ul className="mt-1">
                    {live.map((p) => (
                      <li key={p.id} className="border-b border-line last:border-b-0">
                        <button
                          type="button"
                          className="min-h-[52px] w-full py-2.5 text-left hover:bg-bg"
                          onClick={() => open(inputFor(filters, area.region, p.id))}
                        >
                          <span className="block text-[15px] font-semibold text-ink">{p.name}</span>
                          <span className="block text-[13px] text-ink-3">{p.address ?? p.city}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <div className="planner-map">
        <div>
          {areaPicker && !state ? (
            <>
              <RegionMapPicker
                mode="nationwide"
                selectedId={filters.sigungu}
                onSelect={(s) => {
                  patch({ region: s.region, sigungu: s.id });
                  setAreaPicker(false);
                }}
                className="h-full"
              />
              <button type="button" className="btn-secondary absolute bottom-5 left-1/2 z-[600] -translate-x-1/2 !bg-surface shadow-float" onClick={() => setAreaPicker(false)}>
                <CloseIcon className="h-5 w-5" />
                동네 고르기 닫기
              </button>
            </>
          ) : (
            <MapEmbed
              points={points}
              selectedId={state ? selectedStop : picked}
              hoverId={hover}
              route={!!state}
              emptyHint={state?.status === "ready"}
              onSelect={(id) => {
                if (state) {
                  const s = resolved.flat().find((x) => x.id === id);
                  if (!s) return;
                  setSelectedStop(id);
                  setActiveDay(s.day);
                } else {
                  setPicked(id);
                }
              }}
              ariaLabel={state ? "코스 지도" : "탕 지도"}
              className="h-full"
            />
          )}
          {pickedRow && !state && !areaPicker && (
            <div className="absolute inset-x-3 bottom-20 z-[600] mx-auto max-w-md rounded-card bg-surface p-4 shadow-float lg:bottom-5" role="group" aria-label="고른 탕">
              <button type="button" className="absolute right-1 top-1 grid h-11 w-11 place-items-center text-ink-3 hover:text-ink" aria-label="닫기" onClick={() => setPicked(undefined)}>
                <CloseIcon className="h-5 w-5" />
              </button>
              <p className="pr-10 text-[17px] font-bold text-ink">{pickedRow.bath.name}</p>
              <p className="mt-0.5 pr-10 text-[14px] text-ink-2">{pickedRow.bath.summary || `${pickedRow.bath.city} · ${placeTypeLabel(pickedRow.bath.type)}`}</p>
              <button type="button" className="btn-primary mt-3 w-full" onClick={() => openBath(pickedRow.bath.id)}>
                이 탕으로 짠 코스 보기
              </button>
            </div>
          )}
        </div>
      </div>

      {!state && !areaPicker && (
        <button type="button" className="map-toggle" onClick={() => setMapOn((v) => !v)}>
          {mapOn ? <ListIcon className="h-5 w-5" /> : <MapIcon className="h-5 w-5" />}
          {mapOn ? "목록 보기" : "지도 보기"}
        </button>
      )}
    </div>
  );
}

function CourseWaiting() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 6000);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div aria-busy="true">
      <p role="status" className="text-[15px] font-medium text-ink-2">
        이 동네 탕을 찾아 코스를 짜고 있어요.
        {slow && " 평소보다 오래 걸리네요. 조금만 기다려 주세요."}
      </p>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="mt-5 grid grid-cols-[2.75rem_28px_minmax(0,1fr)] gap-x-3" aria-hidden>
          <span className="skeleton h-4" />
          <span className="skeleton h-7 w-7 !rounded-full" />
          <span className="skeleton h-5 w-2/3" />
        </div>
      ))}
    </div>
  );
}

