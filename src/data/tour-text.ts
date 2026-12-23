// 관광공사 설명글(overview)에서 화면에 쓸 문장과 시설 표시를 고르는 순수 함수.
// 글을 지어내지 않는다: 원문 문장을 그대로 고르거나, 고를 문장이 없으면 비운다.
import { cleanText } from "./tour-parse";

/** 몸에 좋다는 말. 근거를 확인할 수 없는 의료 효능이라 화면에 싣지 않는다. */
const EFFICACY =
  /효능|효과|효험|치료|치유|완화|예방|개선|질환|질병|환자|병원|신경통|관절|류마|고혈압|당뇨|아토피|피부|미용|미백|노화|혈액|혈관|혈중|순환|신진대사|면역|항균|살균|해독|독소|노폐물|성인병|근육|통증|염증|디스크|부인병|위장|소화|불면|스트레스|긴장|피로|재생|보습|보양|건강|약수|약효|좋다고|좋은\s*(?:성분|물|온천)|몸이|유익|인체|체질|비만|다이어트|칼로리|기력|회복|힐링|음이온|에너지|자극|원적외선|소마티드|알칼리\s*음전자|게르마늄/;
/** 확인할 수 없는 자랑, 방송·행사 이야기, 분위기 묘사 */
const BOAST = /최초|최고|최대|최상|유일|하나뿐|가장|제일|으뜸|명품|명성|명소|세계적|독보적|대표적|자랑|손꼽|각광|유명|이름난|유래|전해|소문|호평|사랑받|인기|안성맞춤|추천|◎|한류|드라마|예능|촬영|방송|출처|수상|선정/;
const FLUFF = /매력|추억|여유|특별|만끽|고품격|세련|아름|신비|정취|정겨|향기|향수|프리미엄|프라이빗하게|접근성|뛰어|즐거|다채|풍부|편안|안락|쾌적|행복|취향|병풍|풍광|웰니스|좋다\.|좋은 곳|깨끗|불편|궂은|멀리/;
/** 날짜가 지나면 틀리는 말과, 따로 확인해 보여 주는 값(시간·요금) */
const DATED = /\d{4}\s*년[^.]{0,12}(?:예정|현재|기준)|올해|최근|작년|내년|향후|목표|만에|리뉴얼|새롭게|새로\s*단장|할인|이벤트|프로모션|셔틀|신고가|지정되|\d원|무료|24\s*시|시간|연중무휴|휴무|예약/;
/** 무엇이 어디에 어떻게 있는지 말하는 문장 */
const FACT = /\d|위치|자리|시설|구성|갖추|갖춘|용출|암반|끌어올린|운영|층|기슭|안에|인근|온천수|사용/;
/** 앞 문장 없이는 뜻이 통하지 않는 시작 */
const LINKED = /^(?:또한|또|그|이곳|이곳의|이|특히|그리고|하지만|다만|뿐만|여기|따라서|이를|이 밖|이외|이 외|한편|아울러|이러한|찬물|저녁|여느|주변)(?=[\s,에는은의도])/;

const sentences = (text: string) =>
  text.replace(/\s*\n\s*/g, " ").split(/(?<=[가-힣]\s?[.!?])\s+(?=[^\s])|(?<=다\.)(?=[가-힣A-Z‘“(])/).map((s) => s.trim()).filter(Boolean);

/** 설명글에서 사실만 적은 문장을 앞에서부터 많아야 둘 고른다. 없으면 undefined */
export function aboutText(overview: string | undefined, max = 150): string | undefined {
  const out: string[] = [];
  let len = 0;
  let prevKept = false;
  for (const s of sentences(cleanText(overview))) {
    const ok: boolean = /다\.$/.test(s) && s.length >= 12 && s.length <= 120 && FACT.test(s)
      && ![EFFICACY, BOAST, FLUFF, DATED].some((re) => re.test(s))
      && !/[은는이가] 에 /.test(s) // 책 이름을 <>로 감싼 원문은 태그로 지워져 문장이 깨진다
      && (prevKept || !LINKED.test(s));
    prevKept = ok;
    if (!ok) continue;
    if (len + s.length > max && out.length) break;
    out.push(s);
    len += s.length;
    if (out.length === 2) break;
  }
  return out.length ? out.join(" ") : undefined;
}

const TAGS: [string, RegExp][] = [
  ["노천탕", /노천\s*(?:탕|온천|욕탕|스파)|야외\s*(?:온천|탕)/],
  ["찜질방", /찜질방|찜질\s*(?:시설|스파|방)|불가마|한증막|숯가마|숯굴/],
  ["가족탕", /가족\s*탕|가족\s*온천탕/],
  ["물놀이", /워터파크|물놀이|수영장|파도풀|유수풀|슬라이드|바데풀/],
  ["예약제", /(?<!일부[^.]{0,12})예약제/],
  ["여성 전용", /여성\s*전용\s*(?:목욕탕|사우나|찜질방|온천)/],
];
/** 원문에 적힌 시설 표시. 없다고 적힌 줄은 빼고 센다. */
export function facilityTags(...texts: (string | undefined)[]): string[] {
  const body = texts.flatMap((t) => sentences(cleanText(t))).filter((s) => !/없(?:다|음|으며|습니다)|폐쇄|운영하지\s*않|중단/.test(s)).join("\n");
  return TAGS.filter(([, re]) => re.test(body)).map(([name]) => name);
}

/** 온천수를 쓰는 곳인지 — 이름이나 설명이 온천이라고 말할 때만 */
export function isOnsen(title: string, overview: string | undefined): boolean {
  return /온천|유황천|원탕/.test(title)
    || /온천수|온천탕|온천공|온천욕|대온천|온천이용허가|온천\s*시설이|(?:유황|탄산|식염|해수|실리카)\s*온천/.test(cleanText(overview));
}
