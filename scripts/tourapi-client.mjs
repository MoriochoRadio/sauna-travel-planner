// 한국관광공사 TourAPI 호출 공통 코드 (sync-tourapi.mjs · sync-baths.mjs가 같이 쓴다)
import http from "node:http";
import https from "node:https";

export const DEFAULT_BASE = "https://apis.data.go.kr/B551011/KorService2";

// ── 호출 정책 ──
// GitHub 러너 → apis.data.go.kr 연결이 간헐적으로 10초(fetch 기본 연결 타임아웃)를 넘겨
// 전 지역이 한꺼번에 실패한 적이 있다. 연결 대기를 늘리고, 일시 오류만 백오프 재시도한다.
const TIMEOUT_MS = 30_000;          // 연결·응답 대기 (소켓 무응답 기준)
const MAX_ATTEMPTS = 4;             // 최초 1회 + 재시도 3회
const BACKOFF_MS = 2_000;           // 2초 → 4초 → 8초
export const MAX_CONSECUTIVE_NETWORK_FAILS = 3; // 연결 자체가 연속 실패하면 나머지 호출은 생략

const LIMIT_ERROR = "LIMITED_NUMBER_OF_SERVICE_REQUESTS"; // 뒤에 _EXCEEDS_ERROR, _PER_SECOND_… 가 붙는다
// 사람이 조치해야 하는 응답 (공공데이터포털 게이트웨이 errMsg / 인증 실패 HTTP 상태)
// 예) 키 없음 → 401 SERVICE_KEY_IS_NULL, 미등록 키 → 403 SERVICE_KEY_IS_NOT_REGISTERED_ERROR
const KEY_ERRORS = [
  "SERVICE_KEY_IS_NULL",
  "SERVICE_KEY_IS_NOT_REGISTERED_ERROR",
  "DEADLINE_HAS_EXPIRED_ERROR",     // 활용기간 만료
  "SERVICE_ACCESS_DENIED_ERROR",
  "UNREGISTERED_IP_ERROR",
  "LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR",
];

export class HumanActionError extends Error {}
export class NetworkError extends Error {}   // 연결 실패·타임아웃 (재시도 대상)
export class RetryableError extends Error {} // 429·5xx (재시도 대상)
export class LimitError extends Error {}     // 한도 초과·429 (stopOnLimit일 때: 재시도 없이 전체 중단)
export class BudgetError extends Error {}    // 이번 실행에 정한 호출 상한·시간 상한 도달

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function get(url) {
  const lib = url.startsWith("http:") ? http : https;
  return new Promise((resolveGet, reject) => {
    const req = lib.get(url, { timeout: TIMEOUT_MS }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (body += c));
      res.on("end", () => resolveGet({ status: res.statusCode, body }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error(`${TIMEOUT_MS / 1000}초 내 응답 없음`), { code: "ETIMEDOUT" })));
    req.on("error", reject);
  });
}

async function requestOnce(url, stopOnLimit) {
  let res;
  try { res = await get(url); }
  catch (e) { throw new NetworkError(`연결 실패: ${e.message || e.code || e}`); }
  const { status, body } = res;
  if (stopOnLimit && (status === 429 || body.includes(LIMIT_ERROR))) throw new LimitError(`호출 한도 초과 (HTTP ${status})`);
  const keyError = KEY_ERRORS.find((c) => body.includes(c));
  if (keyError || status === 401 || status === 403) {
    throw new HumanActionError(`키/권한 오류 ${keyError || `HTTP ${status}`}`);
  }
  if (status === 429 || status >= 500) throw new RetryableError(`HTTP ${status}`);
  if (status !== 200) throw new Error(`HTTP ${status}`);
  let json;
  try { json = JSON.parse(body); } catch { throw new Error(`JSON 아닌 응답: ${body.slice(0, 80)}`); }
  const header = json?.response?.header ?? json; // 파라미터 오류 등은 최상위에 resultCode가 온다
  if (header?.resultCode && !/^0+$/.test(header.resultCode)) {
    if (stopOnLimit && String(header.resultCode) === "22") throw new LimitError("호출 한도 초과 (resultCode 22)");
    throw new Error(`resultCode ${header.resultCode} ${header.resultMsg ?? ""}`.trim());
  }
  return json;
}

// key 외에는 모두 선택. 기본값은 sync-tourapi.mjs의 기존 동작 그대로다.
//   stopOnLimit   한도 초과·429를 재시도하지 않고 LimitError로 올린다. 그 뒤의 요청은 보내지 않는다.
//   maxCalls      실제로 보낸 HTTP 요청 수(재시도 포함)의 상한 → 넘기 전에 BudgetError
//   minIntervalMs 요청 사이 최소 간격,  maxRunMs 이 시간이 지나면 새 요청을 보내지 않음
export function createTourApi({
  key, base = DEFAULT_BASE, stopOnLimit = false, maxCalls = Infinity, minIntervalMs = 0, maxRunMs = Infinity, backoffMs = BACKOFF_MS,
}) {
  const startedAt = Date.now();
  let calls = 0;
  let lastAt = 0;
  let halted = null; // 한도 초과·키 오류 뒤에는 같은 오류를 돌려주고 네트워크를 쓰지 않는다
  const byOp = {};

  async function request(op, params) {
    const qs = new URLSearchParams({
      serviceKey: key, MobileOS: "ETC", MobileApp: "saunaplanner", _type: "json", ...params,
    });
    for (let attempt = 1; ; attempt++) {
      if (stopOnLimit && halted) throw halted;
      if (calls >= maxCalls) throw new BudgetError(`호출 상한 ${maxCalls}건 도달`);
      if (Date.now() - startedAt > maxRunMs) throw new BudgetError(`실행 시간 상한 ${Math.round(maxRunMs / 60_000)}분 도달`);
      const wait = lastAt + minIntervalMs - Date.now();
      if (wait > 0) await sleep(wait);
      lastAt = Date.now();
      calls++;
      byOp[op] = (byOp[op] ?? 0) + 1;
      try {
        return await requestOnce(`${base}/${op}?${qs}`, stopOnLimit);
      } catch (e) {
        if (e instanceof LimitError || e instanceof HumanActionError) halted = e;
        const retryable = e instanceof NetworkError || e instanceof RetryableError;
        if (!retryable || attempt === MAX_ATTEMPTS) throw e;
        const delay = backoffMs * 2 ** (attempt - 1);
        console.warn(`   ↻ ${e.message} — ${delay / 1000}초 후 재시도 (${attempt}/${MAX_ATTEMPTS - 1})`);
        await sleep(delay);
      }
    }
  }
  return { request, stats: () => ({ calls, byOp: { ...byOp }, remaining: maxCalls - calls }) };
}

export const itemsOf = (json) => {
  const raw = json?.response?.body?.items?.item;
  return !raw ? [] : Array.isArray(raw) ? raw : [raw];
};
