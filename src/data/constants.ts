/**
 * 브라우저에서도 쓰는 목록과 상한. 검증 라이브러리(zod)를 첫 화면에 싣지 않으려고 schema.ts와 나눴다.
 */
export const REGIONS = [
  "seoul", "busan", "daegu", "incheon", "gwangju", "daejeon", "ulsan", "sejong",
  "gyeonggi", "gangwon", "chungbuk", "chungnam", "jeonbuk", "jeonnam", "gyeongbuk", "gyeongnam", "jeju",
  "gyeongju", // 경주 (경북 안에 있지만 따로 한 지역으로 다룬다)
] as const;
export type Region = (typeof REGIONS)[number];

// 전체 지역 리스트 (드롭다운용)
export const ALL_REGIONS: Region[] = [...REGIONS];

// 한글 명칭
export const REGION_LABELS: Record<Region, string> = {
  seoul: "서울", busan: "부산", daegu: "대구", incheon: "인천", gwangju: "광주",
  daejeon: "대전", ulsan: "울산", sejong: "세종", gyeonggi: "경기", gangwon: "강원",
  chungbuk: "충북", chungnam: "충남", jeonbuk: "전북", jeonnam: "전남",
  gyeongbuk: "경북", gyeongnam: "경남", jeju: "제주", gyeongju: "경주",
};

// quiet·premium·foodie는 근거가 되는 공식 정보가 없어 화면에서 뺐다. 예전 공유 주소가 열리도록 이름만 남긴다.
export const PREFERENCES = ["quiet", "budget", "premium", "family", "solo", "outdoor_spa", "foodie", "jjimjil"] as const;
export type Preference = (typeof PREFERENCES)[number];

// 플래너 입력의 상한 (첫 화면 입력 칸과 서버 검증이 같은 값을 쓴다)
export const NOTE_MAX = 500;
export const ID_MAX = 100; // 시군구·장소 id (가장 긴 실값 ~45자)
export const PICK_KEY = /^[1-4]-(bath|lunch|sight|dinner|stay)$/;
export const PICKS_MAX = 20; // 4일 × 5칸
