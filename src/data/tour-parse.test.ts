import { describe, expect, test } from "vitest";
import { cleanText, parseClosed, parseFee, parseHomepage, parseHours, parseTel, tourText } from "./tour-parse";

// 문장은 전부 테스트용으로 지어낸 것이다 (실제 업소 정보 아님)
const same = (opensAt: string, closesAt: string) => ({ weekday: { opensAt, closesAt }, weekend: { opensAt, closesAt } });

test("cleanText: <br>은 줄바꿈으로, 나머지 태그·특수문자는 걷어낸다", () => {
  expect(cleanText("가능 <br>요금&nbsp;<b>무료</b><BR/>\n끝")).toBe("가능\n요금 무료\n끝");
  expect(cleanText(undefined)).toBe("");
});

describe("parseHours", () => {
  test.each([
    ["06:00~21:00", same("06:00", "21:00")],
    ["매일 6:00 - 21:30", same("06:00", "21:30")],
    ["이용시간 : 오전 6시 ~ 오후 9시 30분", same("06:00", "21:30")],
    ["09:00~18:00 (입장마감 17:00)", same("09:00", "18:00")],
    ["09:00~18:00<br>※ 매표 마감 17:00", same("09:00", "18:00")],
    ["연중무휴 24시간", same("00:00", "24:00")],
    ["24시간 운영", same("00:00", "24:00")],
    ["10:00~익일 02:00", same("10:00", "02:00")],
    ["05:00~24:00", same("05:00", "24:00")],
    ["평일 06:00~20:00<br>주말 05:30~21:00", { weekday: { opensAt: "06:00", closesAt: "20:00" }, weekend: { opensAt: "05:30", closesAt: "21:00" } }],
    ["평일 06:00~20:00 / 주말 및 공휴일 06:00~21:00", { weekday: { opensAt: "06:00", closesAt: "20:00" }, weekend: { opensAt: "06:00", closesAt: "21:00" } }],
    // 여러 시설이 함께 적혀 있으면 탕의 시간만, 어느 시설인지와 함께
    ["사우나 06:00~21:00<br>찜질방 24시간", { ...same("06:00", "21:00"), of: "사우나" }],
    ["[온천]- 평일 06:00~20:00- 주말 06:00~21:00[수영장]- 10:00~18:00※ 변동될 수 있음", { weekday: { opensAt: "06:00", closesAt: "20:00" }, weekend: { opensAt: "06:00", closesAt: "21:00" }, of: "온천" }],
    ["주간 05:00~20:30 / 야간 20:30~05:00", same("00:00", "24:00")],
    ["[평일] 10:00~19:00", { weekday: { opensAt: "10:00", closesAt: "19:00" } }],
  ])("%s", (raw, want) => expect(parseHours(raw)).toEqual(want));

  test.each([
    "", "문의 요망", "일출~일몰", "하절기 06:00~21:00", "3월~10월 09:00~18:00",
    "[사우나]- 06:00~21:00[스파]- 10:00~18:00", "수영장 10:00~18:00", "06:00~12:00, 14:00~20:00",
    "09:00~06:00", "월요일 06:00~14:00", "오전 15:00~18:00", "25:00~27:00", "상시 개방", "화~일 09:00~18:00",
  ])("애매하면 해석하지 않는다: %s", (raw) => expect(parseHours(raw)).toBeUndefined());
});

describe("parseClosed", () => {
  test.each([
    ["연중무휴", { days: [] }],
    ["없음", { days: [] }],
    ["매주 월요일", { days: [1] }],
    ["월요일 휴무", { days: [1] }],
    ["매주 월, 화요일", { days: [1, 2] }],
    ["매월 둘째·넷째 화요일", { days: [2], weeks: [2, 4] }],
    ["매월 1, 3째주 수요일", { days: [3], weeks: [1, 3] }],
    ["매월 마지막 주 월요일", { days: [1], last: true }],
    ["매주 월요일 (공휴일인 경우 정상 영업)", { days: [1], openOnHoliday: true }],
    ["매주 월요일, 1월 1일, 설날 당일, 추석 당일", { days: [1], holidays: ["newyear", "seollal", "chuseok"] }],
    ["매주 월요일~수요일", { days: [1, 2, 3] }],
    ["설, 추석 연휴", { days: [], holidays: ["seollal", "chuseok"], holidaySpan: true }],
    ["매월 첫 번째, 세 번째 화요일", { days: [2], weeks: [1, 3] }],
    ["7월~8월", { days: [], months: [7, 8] }],
    ["매주 주말", { days: [0, 6] }],
    ["[사우나]- 매주 화요일[수영장]- 매주 월요일", { days: [2] }],
    ["명절 당일", { days: [], holidays: ["seollal", "chuseok"] }],
  ])("%s", (raw, want) => expect(parseClosed(raw)).toEqual(want));

  test.each([
    "", "격주 월요일", "매주 월요일(공휴일인 경우 다음 날 휴무)", "부정기 휴무", "시설별 상이", "첫째 월요일, 셋째 화요일",
    "매월 둘째 주", "7월 휴장", "찜질방 매주 월요일", "월요일 오전", "주말",
  ])("애매하면 해석하지 않는다: %s", (raw) => expect(parseClosed(raw)).toBeUndefined());
});

describe("parseFee", () => {
  test.each([
    ["무료", { weekday: 0, weekend: 0 }],
    ["성인 9,000원 / 어린이 6,000원", { weekday: 9000, weekend: 9000 }],
    ["어른 8,000원<br>소인 5,000원<br>경로 7,000원", { weekday: 8000, weekend: 8000 }],
    ["평일 대인 9,000원, 소인 6,000원<br>주말 대인 11,000원, 소인 7,000원", { weekday: 9000, weekend: 11000 }],
    ["7000원", { weekday: 7000, weekend: 7000 }],
    ["사우나 8,000원 / 찜질방 12,000원", { weekday: 8000, weekend: 8000, of: "사우나" }],
    ["[온천]- 대인 11,000원- 소인 8,000원[찜질방]- 대인 13,000원", { weekday: 11000, weekend: 11000, of: "온천" }],
    ["[투숙객]- 6,000원[일반]- 대인 10,000원- 소인 6,000원[지역민]- 대인 8,000원", { weekday: 10000, weekend: 10000 }],
    ["대인 1만원", { weekday: 10000, weekend: 10000 }],
  ])("%s", (raw, want) => expect(parseFee(raw)).toEqual(want));

  test.each([
    "", "없음", "있음", "홈페이지 참조", "일반실 30,000원", "성인 10,5000원", "성인 8,000원 / 성인 9,000원", "성수기 성인 20,000원",
    "성인 8,000원 ~ 12,000원", "평일 성인 9,000원", "어린이 5,000원", "8,000원 / 10,000원",
  ])("애매하면 해석하지 않는다: %s", (raw) => expect(parseFee(raw)).toBeUndefined());
});

test("전화·홈페이지", () => {
  expect(parseTel("관리사무소 054-000-1234")).toBe("054-000-1234");
  expect(parseTel("1588-0000")).toBe("1588-0000");
  expect(parseTel("없음")).toBeUndefined();
  expect(parseHomepage("<a href=\"https://example.com/a?b=1&amp;c=2\" target=\"_blank\">홈</a>")).toBe("https://example.com/a?b=1&c=2");
  expect(parseHomepage("<a href=\"javascript:alert(1)\">x</a>")).toBeUndefined();
  expect(parseHomepage("없음")).toBeUndefined();
});

test("tourText: 관광타입마다 다른 필드에서 원문을 찾는다", () => {
  const base = { contentid: "1", title: "가짜" };
  expect(tourText({
    ...base, contenttypeid: "12", intro: { usetime: "06:00~20:00", restdate: "연중무휴", infocenter: "안내 031-000-0000" },
    info: [{ infoname: "입 장 료", infotext: "성인 9,000원" }, { infoname: "화장실", infotext: "있음" }, { infoname: "주차요금", infotext: "2,000원" }],
  })).toEqual({ hours: "06:00~20:00", closed: "연중무휴", fee: "성인 9,000원", tel: "031-000-0000", homepage: undefined });
  expect(tourText({ ...base, contenttypeid: "39", tel: "02-000-0000", intro: { opentimefood: "11:00~21:00", restdatefood: "매주 월요일" } }))
    .toMatchObject({ hours: "11:00~21:00", closed: "매주 월요일", tel: "02-000-0000" });
  expect(tourText({ ...base, contenttypeid: "28", intro: { usefeeleports: "무료" } }).fee).toBe("무료");
});
