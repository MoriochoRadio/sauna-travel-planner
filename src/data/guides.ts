/**
 * 여행 가이드 — 코스에는 안 적히는, 가기 전에 알아 두면 좋은 준비 이야기.
 * 특정 업소의 시설이나 요금은 적지 않는다(바뀌면 틀린 글이 된다). 그런 값은 코스 화면이 공식 정보로 보여 준다.
 */
export type TravelGuide = {
  slug: string;
  title: string;
  region: string;
  readMinutes: number;
  intro: string;
  essentials: string[];
  sections: { title: string; body: string }[];
  course: { href: string; label: string };
};

export const travelGuides: TravelGuide[] = [
  {
    slug: "first-onsen-checklist",
    title: "처음 가는 온천, 무엇을 챙길까",
    region: "전국",
    readMinutes: 1,
    intro: "탕에서 오래 버티는 것보다 무리하지 않는 게 먼저예요. 나서기 전에 볼 것과 가서 지킬 것을 적어 두었어요.",
    essentials: ["그날 여는 시간과 쉬는 날", "갈아입을 옷과 수건", "마실 물", "돌아올 차편"],
    sections: [
      { title: "나서기 전에 전화 한 통", body: "여는 시간과 요금은 철마다 바뀌기도 하고, 물을 가는 날은 갑자기 쉬기도 해요. 멀리 갈수록 그날 아침에 한 번 더 확인하세요." },
      { title: "어지러우면 바로 나오기", body: "뜨거운 탕에서 어지럽거나 속이 불편하면 바로 나와 앉으세요. 앓는 병이 있거나 임신 중이거나 먹는 약이 있다면 의사에게 먼저 물어보세요. 술을 마신 뒤에는 들어가지 마세요." },
      { title: "나온 뒤에는 느슨하게", body: "물을 마시고 조금 앉아 있다가 움직이세요. 바로 운전대를 잡는 일정은 피하는 게 좋아요." },
    ],
    course: { href: "#top", label: "가까운 탕 고르러 가기" },
  },
  {
    slug: "busan-slow-spa-day",
    title: "도시에서 보내는 하루 온천",
    region: "부산",
    readMinutes: 1,
    intro: "멀리 가지 않고 하루만 쉬고 싶을 때, 탕과 식사와 산책을 가까운 곳끼리 이어 보세요.",
    essentials: ["마지막 입장 시각", "주차할 곳이나 가까운 역", "저녁에 돌아올 길"],
    sections: [
      { title: "탕은 오전에", body: "오전에 탕에 들어가면 남은 하루가 느슨해져요. 빈속이나 밥을 먹은 직후는 피하고, 들어가기 전에 물을 한 컵 마시세요." },
      { title: "가까운 곳끼리 묶기", body: "점심과 볼거리는 탕에서 가까운 곳으로 고르세요. 목욕한 뒤에는 조금만 걸어도 평소보다 지쳐요." },
    ],
    course: { href: "/?region=busan&days=1", label: "부산 당일 코스 보기" },
  },
  {
    slug: "one-night-hot-spring-reset",
    title: "하루 자고 오는 온천 여행",
    region: "강원, 경북",
    readMinutes: 1,
    intro: "산 가까이 있는 온천은 오가는 길이 길어요. 첫날을 비워 두면 훨씬 편해요.",
    essentials: ["눈·비 예보와 산길 사정", "숙소 입실 시각", "둘째 날 탕이 여는지"],
    sections: [
      { title: "첫날은 한 곳만", body: "산길은 날씨에 따라 걸리는 시간이 크게 달라져요. 도착해서 탕 한 곳만 들러도 괜찮은 일정으로 잡으세요." },
      { title: "둘째 날은 일찍 끝내기", body: "아침에 탕에 다녀와 점심을 먹고 돌아오면 어두운 산길을 피할 수 있어요. 겨울에는 해가 5시 무렵 지기 시작해요." },
    ],
    course: { href: "/?region=gyeongbuk&days=2", label: "경북 1박 2일 코스 보기" },
  },
];
