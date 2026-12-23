// scripts/sync-baths.mjs를 가짜 TourAPI 서버에 붙여 끝까지 실행해 본다 (실제 키·실제 호출 없음).
// 장소는 전부 지어낸 이름이고, 좌표만 시군구 중심점을 쓴다.
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { spawn } from "node:child_process";
import { createServer, type Server, type ServerResponse } from "node:http";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import { parseFile, type BathsFile } from "../../scripts/sync-baths-lib.mjs";
import { GENERATED_SIGUNGUS } from "./sigungu.generated";

type Item = Record<string, string>;
type Status = {
  result: string; calls: number; maxCalls: number; changed: boolean; stoppedBy: string | null; errors: string[]; dropped: string[]; coordSkipped: string[]; listExcluded: string[];
  saved: { baths: number; withNearby: number }; remaining: { details: number; nearby: number; intros: number };
};

const spot = (region: string) => GENERATED_SIGUNGUS.find((s) => s.region === region)!;
const near = (id: string, region: string, sido: string, title: string, o: Item = {}, dLat = 0): Item => ({
  contentid: id, contenttypeid: "12", title, addr1: `${sido} ${spot(region).name} 어느로 1`, tel: "", cat1: "",
  mapx: String(spot(region).lng), mapy: String(spot(region).lat + dLat), lclsSystm1: "EX", lclsSystm2: "EX05", lclsSystm3: "EX050100",
  lDongRegnCd: "11", lDongSignguCd: "110", modifiedtime: "20260101000000", ...o,
});

let dir: string;
let server: Server;
let base: string;
let requests: { op: string; q: URLSearchParams }[];
let world: { baths: Item[]; keyword: Item[]; overview: Record<string, string>; override?: (n: number, op: string, res: ServerResponse) => boolean };

const TYPE_LCLS: Record<string, Item> = {
  "39": { lclsSystm1: "FD", lclsSystm2: "FD01", lclsSystm3: "FD010100" },
  "12": { lclsSystm1: "VE", lclsSystm2: "VE07", lclsSystm3: "VE070100" },
  "32": { lclsSystm1: "AC", lclsSystm2: "AC01", lclsSystm3: "AC010100" },
};

function respond(op: string, q: URLSearchParams): Item[] {
  if (Number(q.get("pageNo") ?? 1) > 1) return [];
  const id = q.get("contentId") ?? "";
  const all = [...world.baths, ...world.keyword];
  switch (op) {
    case "areaBasedList2": return world.baths.filter((b) => b.lclsSystm3 === q.get("lclsSystm3"));
    case "searchKeyword2": return all.filter((b) => b.title.includes(q.get("keyword")!));
    case "detailCommon2": {
      const b = all.find((x) => x.contentid === id);
      return b ? [{ ...b, homepage: "<a href=\"https://example.com/\">홈</a>", overview: world.overview[id] ?? "대욕장과 노천탕이 있다.<br>가짜 설명" }] : [];
    }
    case "detailIntro2": return [q.get("contentTypeId") === "39"
      ? { contentid: id, contenttypeid: "39", opentimefood: "11:00~21:00", restdatefood: "매주 월요일" }
      : { contentid: id, contenttypeid: "12", usetime: "06:00~21:00", restdate: "연중무휴", infocenter: "" }];
    case "detailInfo2": return [{ contentid: id, contenttypeid: "12", serialnum: "0", infoname: "입 장 료", infotext: "성인 9,000원", fldgubun: "3" }];
    case "locationBasedList2": {
      const type = q.get("contentTypeId")!;
      return Array.from({ length: 7 }, (_, i) => ({
        contentid: `${type}-${q.get("mapX")}-${i}`, contenttypeid: type, title: `가짜장소 ${type}-${i}`, addr1: "어디", mapx: q.get("mapX")!,
        mapy: String(Number(q.get("mapY")) + 0.002 * (i + 1)), dist: "1", modifiedtime: "20260101000000", ...TYPE_LCLS[type],
      }));
    }
    default: return [];
  }
}

beforeEach(async () => {
  requests = [];
  world = {
    baths: [
      near("1", "seoul", "서울특별시", "가짜 서울온천"), near("2", "seoul", "서울특별시", "가짜 서울찜질방", { lclsSystm3: "EX050200" }, 0.01),
      near("3", "busan", "부산광역시", "가짜 부산온천"), near("4", "jeju", "제주특별자치도", "가짜 제주스파"),
      near("5", "daegu", "대구광역시", "가짜 미용"), near("6", "seoul", "서울특별시", "바다 온천", { mapx: "117.99", mapy: "19.69" }),
    ],
    keyword: [near("7", "busan", "부산광역시", "가짜온천호텔", { contenttypeid: "32", lclsSystm3: "AC010100" }), near("8", "busan", "부산광역시", "온천천 산책길", { lclsSystm3: "VE030500" })],
    overview: { "5": "얼굴 관리를 받는 곳" },
  };
  dir = mkdtempSync(join(tmpdir(), "sync-baths-"));
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "src", "data"), { recursive: true });
  for (const f of ["sync-baths.mjs", "sync-baths-lib.mjs", "sync-tourapi-lib.mjs", "tourapi-client.mjs"]) {
    copyFileSync(fileURLToPath(new URL(`../../scripts/${f}`, import.meta.url)), join(dir, "scripts", f));
  }
  copyFileSync(fileURLToPath(new URL("./sigungu.generated.ts", import.meta.url)), join(dir, "src", "data", "sigungu.generated.ts"));
  server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://mock");
    const op = url.pathname.split("/").pop()!;
    requests.push({ op, q: url.searchParams });
    if (world.override?.(requests.length, op, res)) return;
    const items = respond(op, url.searchParams);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ response: { header: { resultCode: "0000", resultMsg: "OK" }, body: { items: items.length ? { item: items } : "", totalCount: items.length } } }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/svc`;
});
afterEach(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

const OUT = () => join(dir, "src", "data", "baths.generated.ts");
async function run(env: Record<string, string> = {}): Promise<{ data: BathsFile | null; status: Status; stdout: string; sent: number }> {
  const from = requests.length;
  let stdout = "";
  await new Promise<void>((done, fail) => {
    const child = spawn(process.execPath, [join(dir, "scripts", "sync-baths.mjs")], {
      env: { ...process.env, TOURAPI_KEY: "mock-key", TOURAPI_BASE: base, BATHS_INTERVAL_MS: "0", BATHS_BACKOFF_MS: "1", BATHS_MAX_CALLS: "", GITHUB_OUTPUT: "", GITHUB_STEP_SUMMARY: "", ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (c) => (stdout += c));
    child.stderr.on("data", (c) => (stdout += c));
    child.on("error", fail);
    child.on("exit", (code) => (code === 0 ? done() : fail(new Error(`exit ${code}\n${stdout}`))));
  });
  return {
    data: existsSync(OUT()) ? parseFile(readFileSync(OUT(), "utf8")) : null,
    status: JSON.parse(readFileSync(join(dir, "src", "data", "baths-status.json"), "utf8")),
    stdout, sent: requests.length - from,
  };
}

describe("sync-baths", () => {
  test("목록 → 상세 → 주변까지 받아 원문 그대로 저장한다", async () => {
    const { data, status } = await run();
    expect(status).toMatchObject({ result: "ok", errors: [], remaining: { details: 0, nearby: 0, intros: 0 } });
    expect(Object.keys(data!.baths).sort()).toEqual(["1", "2", "3", "4"]);
    expect(data!.baths["1"]).toMatchObject({
      title: "가짜 서울온천", overview: "대욕장과 노천탕이 있다.<br>가짜 설명", homepage: "<a href=\"https://example.com/\">홈</a>",
      intro: { usetime: "06:00~21:00", restdate: "연중무휴" }, info: [{ infoname: "입 장 료", infotext: "성인 9,000원" }],
    });
    const nearby = data!.baths["1"].nearby!;
    expect([nearby.food.length, nearby.sight.length, nearby.stay.length]).toEqual([5, 5, 3]);
    expect(nearby.food[0].m).toBeLessThan(nearby.food[1].m);
    // 여는 시간은 코스에 쓸 앞쪽 몇 곳만
    expect(nearby.food.map((r) => Boolean(data!.places[r.id].intro))).toEqual([true, true, true, false, false]);
    expect(nearby.stay.every((r) => !data!.places[r.id].intro)).toBe(true);
    // 거른 곳
    expect(data!.excluded["5"].reason).toContain("설명이 없음");
    expect(status.coordSkipped[0]).toContain("바다 온천");
    expect(status.listExcluded.join("\n")).toMatch(/가짜온천호텔.*숙박[\s\S]*온천천/);
    expect(requests.every((r) => !r.q.has("areaCode") && !r.q.has("cat3"))).toBe(true);
  }, 30_000);

  test("다시 돌리면 목록만 확인하고 파일은 그대로 둔다", async () => {
    await run();
    const before = readFileSync(OUT(), "utf8");
    const again = await run();
    expect(again.sent).toBe(6); // 분류 2 + 키워드 4
    expect(again.status.changed).toBe(false);
    expect(readFileSync(OUT(), "utf8")).toBe(before);
  }, 30_000);

  test("호출 상한을 넘지 않고, 다음 실행이 남은 곳부터 이어받아 같은 결과가 된다", async () => {
    const seen: number[] = [];
    let last = await run({ BATHS_MAX_CALLS: "16" });
    expect(last.sent).toBeLessThanOrEqual(16);
    expect(last.status.result).toBe("in_progress");
    expect(last.status.saved.baths).toBe(1);
    for (let i = 0; i < 12 && last.status.result === "in_progress"; i++) {
      last = await run({ BATHS_MAX_CALLS: "16" });
      expect(last.sent).toBeLessThanOrEqual(16);
      seen.push(last.status.saved.baths);
    }
    expect(last.status.result).toBe("ok");
    expect(seen).toEqual([...seen].sort((a, b) => a - b)); // 줄지 않는다
    expect(Object.values(last.data!.baths).every((b) => b.nearby)).toBe(true);
    expect(last.status.saved.baths).toBe(4);
  }, 60_000);

  test("429가 오면 재시도 없이 바로 멈추고 받은 곳까지만 저장한다", async () => {
    world.override = (n, _op, res) => { if (n < 14) return false; res.statusCode = 429; res.end("Too Many Requests"); return true; };
    const { data, status, sent } = await run();
    expect(sent).toBe(14);
    expect(status.result).toBe("limited");
    expect(Object.keys(data!.baths)).toHaveLength(2); // 목록 6 + 상세 3×2 + 세 번째 곳 1건째 성공, 다음에서 429 → 세 번째는 버림
  }, 30_000);

  test("하루 한도 초과(오류 코드 22, HTTP 200 XML)도 바로 멈추고 기존 파일을 유지한다", async () => {
    await run();
    const before = readFileSync(OUT(), "utf8");
    world.override = (_n, _op, res) => {
      res.end("<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR</returnAuthMsg><returnReasonCode>22</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>");
      return true;
    };
    const { status, sent } = await run();
    expect(sent).toBe(1);
    expect(status).toMatchObject({ result: "limited", changed: false });
    expect(readFileSync(OUT(), "utf8")).toBe(before);
  }, 30_000);

  test("서버 오류가 이어지면 멈추고 기존 파일을 유지한다", async () => {
    await run();
    const before = readFileSync(OUT(), "utf8");
    world.override = (_n, _op, res) => { res.statusCode = 503; res.end(""); return true; };
    const { status, sent } = await run();
    expect(status.result).toBe("failed");
    expect(sent).toBe(5 * 4); // 5건 연속 실패 × (최초 1 + 재시도 3)
    expect(readFileSync(OUT(), "utf8")).toBe(before);
  }, 30_000);

  test("키 오류는 한 번만 부르고 멈추며, 키를 어디에도 남기지 않는다", async () => {
    world.override = (_n, _op, res) => { res.statusCode = 403; res.end("SERVICE_KEY_IS_NOT_REGISTERED_ERROR"); return true; };
    const { data, status, sent, stdout } = await run();
    expect(sent).toBe(1);
    expect(status.result).toBe("key_error");
    expect(data).toBeNull();
    expect(JSON.stringify(status) + stdout).not.toContain("mock-key");
    expect((await run({ TOURAPI_KEY: "" })).sent).toBe(0);
  }, 30_000);

  test("수정일이 바뀐 곳만 다시 받고, 목록에서 내려간 곳은 지운다", async () => {
    await run();
    world.baths = world.baths.filter((b) => b.contentid !== "4").map((b) => (b.contentid === "3" ? { ...b, title: "가짜 부산온천 새이름", modifiedtime: "20260202000000" } : b));
    const from = requests.length;
    const { data, status } = await run();
    expect(status.dropped).toEqual(["가짜 제주스파"]);
    expect(data!.baths["3"].title).toBe("가짜 부산온천 새이름");
    expect(data!.baths["3"].nearby).toBeDefined(); // 자리가 그대로면 주변은 다시 받지 않는다
    expect(requests.slice(from + 6).map((r) => [r.op, r.q.get("contentId")])).toEqual([["detailCommon2", "3"], ["detailIntro2", "3"], ["detailInfo2", "3"]]);
  }, 30_000);

  test("목록이 비어 오면 API 이상으로 보고 저장한 곳을 지우지 않는다", async () => {
    await run();
    world.baths = [];
    const { data, status } = await run();
    expect(Object.keys(data!.baths)).toHaveLength(4);
    expect(status.errors.join()).toContain("0건");
  }, 30_000);
});
