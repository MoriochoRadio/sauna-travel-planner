// 온천·사우나·찜질방과 주변 장소를 한국관광공사 TourAPI에서 받아 저장한다.
// 실행: TOURAPI_KEY=xxx node scripts/sync-baths.mjs   (상한 조절: BATHS_MAX_CALLS=60)
// 결과: src/data/baths.generated.ts (원문 필드 그대로), src/data/baths-status.json (이번 실행 기록)
//
// 순서: ① 목록(분류 코드 2개 + 키워드 4개) → ② 탕 상세(common·intro·info) → ③ 주변 목록 → ④ 주변 여는 시간
// 하루 1,000건 한도 안에서 나눠 받는다. 상한에 닿으면 받은 만큼 저장하고, 다음 실행이 남은 곳부터 이어받는다.
// 이미 받은 곳은 API의 수정일(modifiedtime)이 바뀌었을 때만 다시 받는다.
//
// fail-safe: 실패한 곳은 기존 데이터를 그대로 둔다. 새로 바뀐 것이 없으면 파일을 쓰지 않는다.
//   한도 초과·429가 오면 재시도 없이 그 자리에서 멈춘다. 키 오류만 GITHUB_OUTPUT `alert`로 알린다.
import { readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { parseAnchors } from "./sync-tourapi-lib.mjs";
import {
  DEFAULT_BASE, HumanActionError, NetworkError, LimitError, BudgetError, MAX_CONSECUTIVE_NETWORK_FAILS, createTourApi, itemsOf,
} from "./tourapi-client.mjs";
import {
  BATH_CLASSES, BATH_KEYWORDS, NEARBY, listExclusion, detailExclusion, bathScope, bathCoordProblem, rotateByRegion, pickNearby,
  rawPlace, rawCommon, rawIntro, rawInfo, renderFile, parseFile,
} from "./sync-baths-lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "../src/data/baths.generated.ts");
const STATUS_OUT = resolve(here, "../src/data/baths-status.json");
const SIGUNGU_SRC = resolve(here, "../src/data/sigungu.generated.ts");
const KEY = process.env.TOURAPI_KEY;

// 개발 키는 하루 1,000건. 같은 키를 쓰는 sync-tourapi.mjs가 약 190건, 사이트도 일부 쓰므로 650건까지만.
const MAX_CALLS = Math.max(1, Math.min(900, Number(process.env.BATHS_MAX_CALLS) || 650));
const DETAIL_SHARE = 0.7;          // 탕 상세에 먼저 쓰는 몫. 나머지는 주변 장소
const MIN_INTERVAL_MS = Number(process.env.BATHS_INTERVAL_MS ?? 300);
const MAX_RUN_MS = 20 * 60_000;    // 워크플로 제한 시간 전에 스스로 멈추고 저장
const MAX_CONSECUTIVE_FAILS = 5;   // 연결은 되는데 오류 응답만 이어질 때
const MAX_PAGES = 5;               // 목록 한 종류당 100건 × 5쪽
const REFRESH_DETAIL_DAYS = 180;   // 수정일이 그대로여도 이만큼 지나면 다시 확인
const REFRESH_NEARBY_DAYS = 60;
const REFRESH_PER_RUN = 25;        // 오래돼서 다시 받는 곳은 한 번에 조금씩
const MAX_DROP_SHARE = 0.2;        // 목록에서 한꺼번에 많이 사라지면 API 이상으로 보고 지우지 않는다

const now = new Date();
const nowIso = now.toISOString();
const daysSince = (iso) => (iso ? (now - new Date(iso)) / 86_400_000 : Infinity);
const redact = (s) => (KEY ? s.split(KEY).join("***").split(encodeURIComponent(KEY)).join("***") : s);

class StopError extends Error {}
const api = createTourApi({
  key: KEY, base: process.env.TOURAPI_BASE || DEFAULT_BASE,
  stopOnLimit: true, maxCalls: MAX_CALLS, minIntervalMs: MIN_INTERVAL_MS, maxRunMs: MAX_RUN_MS,
  ...(process.env.BATHS_BACKOFF_MS ? { backoffMs: Number(process.env.BATHS_BACKOFF_MS) } : {}),
});

const errors = [];
let networkFails = 0;
let fails = 0;
// 멈춰야 하는 오류는 그대로 올리고, 그 밖의 실패는 기록한 뒤 null (그 항목만 건너뜀)
async function call(label, op, params) {
  try {
    const items = itemsOf(await api.request(op, params));
    networkFails = 0;
    fails = 0;
    return items;
  } catch (e) {
    if (e instanceof LimitError || e instanceof BudgetError || e instanceof HumanActionError) throw e;
    if (/^resultCode 0?3\b/.test(e.message)) { networkFails = 0; fails = 0; return []; } // NODATA_ERROR
    errors.push(`${label} ${op}: ${e.message}`);
    console.warn(`   ${label} ${op} 실패 — ${e.message}`);
    networkFails = e instanceof NetworkError ? networkFails + 1 : 0;
    fails++;
    if (networkFails >= MAX_CONSECUTIVE_NETWORK_FAILS || fails >= MAX_CONSECUTIVE_FAILS) throw new StopError(`연속 ${fails}회 실패`);
    return null;
  }
}

// ── 기존 파일 ──
function loadPrevious() {
  if (!existsSync(OUT)) return { generatedAt: null, baths: {}, places: {}, excluded: {} };
  // 해석하지 못하면 예외로 끝낸다 — 모은 데이터를 빈 상태로 덮어쓰지 않기 위해
  return parseFile(readFileSync(OUT, "utf8").replace(/\r\n/g, "\n"));
}
const prev = loadPrevious();
const { baths, places, excluded } = structuredClone({ baths: prev.baths, places: prev.places, excluded: prev.excluded });

let anchors = {};
try { anchors = parseAnchors(readFileSync(SIGUNGU_SRC, "utf8")); }
catch (e) { console.warn(`시군구 중심점 읽기 실패 — 좌표는 대한민국 범위만 검사: ${e.message}`); }

// 거르는 규칙이 바뀌었을 수 있으니 저장된 곳도 다시 판정한다 (호출 없음)
for (const [id, b] of Object.entries(baths)) {
  const reason = detailExclusion(b);
  if (!reason) continue;
  excluded[id] = { title: b.title, ...(b.modifiedtime ? { modifiedtime: b.modifiedtime } : {}), reason };
  delete baths[id];
}

const listCounts = {};
const listExcluded = [];
const coordSkipped = [];
const dropped = [];
const done = { details: 0, nearby: 0, intros: 0 };

// ── ① 목록 ──
async function fetchList(label, op, params) {
  const out = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const items = await call(label, op, { numOfRows: "100", pageNo: String(page), arrange: "C", ...params });
    if (items === null) return { items: out, complete: false };
    out.push(...items);
    if (items.length < 100) return { items: out, complete: true };
  }
  console.warn(`   ${label}: ${MAX_PAGES}쪽을 넘어 뒤쪽은 받지 않음`);
  return { items: out, complete: false };
}

async function collectCandidates() {
  const found = new Map();
  let complete = true;
  const add = (label, r) => {
    listCounts[label] = r.items.length;
    complete &&= r.complete;
    for (const i of r.items) if (i.contentid && !found.has(i.contentid)) found.set(i.contentid, i);
  };
  for (const c of BATH_CLASSES) {
    const r = await fetchList(c.name, "areaBasedList2", {
      lclsSystm1: c.code.slice(0, 2), lclsSystm2: c.code.slice(0, 4), lclsSystm3: c.code,
    });
    if (r.items.length === 0) { complete = false; errors.push(`${c.name}(${c.code}) 목록이 0건`); }
    add(c.code, r);
  }
  for (const k of BATH_KEYWORDS) add(k, await fetchList(k, "searchKeyword2", { keyword: k }));

  const candidates = new Map();
  for (const i of found.values()) {
    const reason = listExclusion(i);
    if (reason) { listExcluded.push(`${i.title} — ${reason}`); continue; }
    const problem = bathCoordProblem(i, anchors);
    if (problem) { coordSkipped.push(`${i.title} (${i.mapy},${i.mapx}) ${problem}`); continue; }
    candidates.set(i.contentid, i);
  }
  console.log(`① 목록 ${found.size}곳 → 후보 ${candidates.size}곳 (${Object.entries(listCounts).map(([k, v]) => `${k} ${v}`).join(", ")})`);

  // 목록을 끝까지 받았는데 없는 곳 = API에서 내려간 곳
  if (complete) {
    const gone = Object.keys(baths).filter((id) => !candidates.has(id));
    if (gone.length > Math.max(3, Object.keys(baths).length * MAX_DROP_SHARE)) {
      errors.push(`저장한 탕 ${gone.length}곳이 목록에 없음 — 한꺼번에 너무 많아 지우지 않음`);
    } else for (const id of gone) { dropped.push(baths[id].title); delete baths[id]; }
    for (const id of Object.keys(excluded)) if (!candidates.has(id)) delete excluded[id];
  }
  return candidates;
}

// ── ② 탕 상세 ──
const isBlocked = (i) => excluded[i.contentid] && excluded[i.contentid].modifiedtime === i.modifiedtime;
function detailQueue(candidates) {
  const list = [...candidates.values()].filter((i) => !isBlocked(i));
  const fresh = list.filter((i) => !baths[i.contentid]);
  const changed = list.filter((i) => baths[i.contentid] && baths[i.contentid].modifiedtime !== i.modifiedtime);
  const old = list.filter((i) => baths[i.contentid]?.modifiedtime === i.modifiedtime && daysSince(baths[i.contentid].fetchedAt) > REFRESH_DETAIL_DAYS);
  return [...rotateByRegion(fresh), ...rotateByRegion(changed), ...rotateByRegion(old).slice(0, REFRESH_PER_RUN)];
}

async function fetchDetail(item) {
  const id = item.contentid;
  const common = await call(item.title, "detailCommon2", { contentId: id });
  if (!common) return;
  if (common.length === 0) { errors.push(`${item.title} detailCommon2: 빈 응답`); return; }
  // 한 곳의 상세는 셋을 다 받았을 때만 저장한다
  const intro = await call(item.title, "detailIntro2", { contentId: id, contentTypeId: item.contenttypeid });
  if (!intro) return;
  const info = await call(item.title, "detailInfo2", { contentId: id, contentTypeId: item.contenttypeid });
  if (!info) return;
  const bath = {
    ...rawPlace(item), ...rawCommon(common[0]),
    ...(item.modifiedtime ? { modifiedtime: item.modifiedtime } : {}), // 목록과 비교하는 값이므로 목록 쪽을 남긴다
    intro: rawIntro(intro[0] ?? {}), info: rawInfo(info), fetchedAt: nowIso,
  };
  done.details++;
  const reason = detailExclusion(bath) ?? bathCoordProblem(bath, anchors);
  if (reason) {
    delete baths[id];
    excluded[id] = { title: item.title, ...(item.modifiedtime ? { modifiedtime: item.modifiedtime } : {}), reason };
    return;
  }
  delete excluded[id];
  const old = baths[id];
  const moved = old && (old.mapx !== bath.mapx || old.mapy !== bath.mapy);
  baths[id] = { ...bath, ...(old?.nearby && !moved ? { nearby: old.nearby, nearbyAt: old.nearbyAt } : {}) };
}

// ── ③④ 주변 ──
async function fetchNearby(bath, bathIds) {
  const nearby = {};
  const received = [];
  for (const spec of NEARBY) {
    const items = await call(bath.title, "locationBasedList2", {
      numOfRows: String(spec.rows), pageNo: "1", arrange: "E",
      mapX: bath.mapx, mapY: bath.mapy, radius: String(spec.radius), contentTypeId: spec.contentTypeId,
    });
    if (!items) return;
    const picked = pickNearby(items, spec, bath, bathIds);
    nearby[spec.key] = picked.map(({ item, m }) => ({ id: item.contentid, m }));
    received.push(...picked.map((p) => p.item));
  }
  // 세 종류를 다 받은 뒤에 한꺼번에 반영
  for (const i of received) {
    const old = places[i.contentid];
    const same = old && old.modifiedtime === i.modifiedtime;
    places[i.contentid] = { ...rawPlace(i), ...(same && old.introAt ? { intro: old.intro, introAt: old.introAt } : {}) };
  }
  bath.nearby = nearby;
  bath.nearbyAt = nowIso;
  done.nearby++;
}

const introTargets = (bath) => NEARBY.flatMap((s) => (bath.nearby?.[s.key] ?? []).slice(0, s.intro))
  .map((r) => places[r.id]).filter((p) => p && !p.introAt);

async function fillNearby() {
  const bathIds = new Set(Object.keys(baths));
  // 코스에 넣지 않는 곳(온천 지역·물놀이장 등)은 주변을 찾지 않는다
  const all = rotateByRegion(Object.values(baths).filter((b) => !bathScope(b)));
  const missing = all.filter((b) => !b.nearbyAt);
  const old = all.filter((b) => b.nearbyAt && daysSince(b.nearbyAt) > REFRESH_NEARBY_DAYS)
    .sort((a, b) => a.nearbyAt.localeCompare(b.nearbyAt)).slice(0, REFRESH_PER_RUN);
  const refetch = new Set([...missing, ...old]);
  // 지난번에 소개 정보를 못 받은 곳을 마저 받고, 새 탕으로 넘어간다
  for (const bath of [...all.filter((b) => !refetch.has(b)), ...refetch]) {
    if (refetch.has(bath)) await fetchNearby(bath, bathIds);
    for (const p of introTargets(bath)) {
      const intro = await call(p.title, "detailIntro2", { contentId: p.contentid, contentTypeId: p.contenttypeid });
      if (!intro) continue;
      p.intro = rawIntro(intro[0] ?? {});
      p.introAt = nowIso;
      done.intros++;
    }
  }
}

// ── 실행 ──
let stop = null;
let human = KEY ? null : "TOURAPI_KEY 시크릿이 비어 있음";
let pendingDetails = null;
if (!human) {
  try {
    const candidates = await collectCandidates();
    const queue = detailQueue(candidates);
    pendingDetails = queue.length;
    const runDetails = async (limit) => {
      while (queue.length && api.stats().calls + 3 <= limit) {
        await fetchDetail(queue.shift());
        pendingDetails = queue.length;
      }
    };
    await runDetails(Math.floor(MAX_CALLS * DETAIL_SHARE));
    console.log(`② 상세 ${done.details}곳 받음, 남은 ${queue.length}곳`);
    await fillNearby();
    // 주변까지 다 채우고도 호출이 남으면 상세를 이어서
    if (queue.length) { await runDetails(MAX_CALLS); await fillNearby(); }
  } catch (e) {
    if (e instanceof HumanActionError) human = e.message;
    else if (e instanceof LimitError || e instanceof BudgetError || e instanceof StopError) stop = e;
    else throw e;
  }
}

// 어떤 탕에서도 쓰지 않는 주변 장소는 지운다
const used = new Set(Object.values(baths).flatMap((b) => Object.values(b.nearby ?? {}).flat().map((r) => r.id)));
for (const id of Object.keys(places)) if (!used.has(id)) delete places[id];

const before = { baths: prev.baths, places: prev.places, excluded: prev.excluded };
const key = (o) => renderFile({ generatedAt: null, ...o });
const changed = key({ baths, places, excluded }) !== key(before);
if (changed) writeFileSync(OUT, renderFile({ generatedAt: nowIso, baths, places, excluded }));

const list = Object.values(baths);
const inScope = list.filter((b) => !bathScope(b));
const pendingNearby = inScope.filter((b) => !b.nearbyAt).length;
const pendingIntros = new Set(inScope.flatMap(introTargets).map((p) => p.contentid)).size;
const { calls, byOp } = api.stats();
const result = human ? "key_error"
  : stop instanceof LimitError ? "limited"
  : stop instanceof StopError ? "failed"
  : pendingDetails || pendingNearby || pendingIntros ? "in_progress"
  : errors.length ? "partial" : "ok";
const status = {
  lastAttemptAt: nowIso, result, stoppedBy: human ?? stop?.message ?? null, changed,
  calls, maxCalls: MAX_CALLS, callsByOp: byOp,
  listCounts,
  saved: { baths: list.length, notInCourse: list.length - inScope.length, withNearby: inScope.length - pendingNearby, places: Object.keys(places).length, excluded: Object.keys(excluded).length },
  thisRun: done,
  remaining: { details: pendingDetails, nearby: pendingNearby, intros: pendingIntros },
  dropped, coordSkipped, errors, listExcluded,
};
writeFileSync(STATUS_OUT, redact(JSON.stringify(status, null, 2)) + "\n");

const line = `결과: ${result} — 호출 ${calls}/${MAX_CALLS}건, 탕 ${list.length}곳(코스에 쓰는 ${inScope.length}곳 중 주변까지 ${inScope.length - pendingNearby}곳), 주변 장소 ${status.saved.places}곳, ` +
  `남은 일: 상세 ${pendingDetails ?? "?"} · 주변 ${pendingNearby} · 여는 시간 ${pendingIntros}, 파일 ${changed ? "갱신" : "그대로"}` +
  (status.stoppedBy ? ` (멈춘 이유: ${status.stoppedBy})` : "");
console.log(redact(line));
const alert = human ? `TourAPI ${human}` : "";
if (result === "limited" || result === "failed" || result === "partial") console.log(redact(`::warning::온천·찜질방 동기화 ${result} — ${status.stoppedBy ?? errors[0]}`));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `result=${result}\nalert=${redact(alert).replace(/\s+/g, " ")}\n`);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, redact(`### 온천·찜질방 동기화\n\n${line}\n\n\`\`\`json\n${JSON.stringify({ ...status, listExcluded: listExcluded.length }, null, 2)}\n\`\`\`\n`));
}
