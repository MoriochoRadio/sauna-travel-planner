// 한국관광공사 TourAPI 응답을 그대로 담는 형태 (scripts/sync-baths.mjs → baths.generated.ts)
// 필드 이름과 값은 API 원문이다. 숫자·좌표도 문자열이고, 줄바꿈은 <br> 태그로 들어온다.
export interface TourPlace {
  contentid: string;
  contenttypeid: string; // 12 관광지, 28 레포츠, 32 숙박, 39 음식점
  title: string;
  addr1?: string;
  addr2?: string;
  tel?: string;
  mapx?: string; // 경도
  mapy?: string; // 위도
  lclsSystm1?: string;
  lclsSystm2?: string;
  lclsSystm3?: string;
  lDongRegnCd?: string;
  lDongSignguCd?: string;
  modifiedtime?: string;
  intro?: Record<string, string>; // detailIntro2 (여는 시간·쉬는 날 등, 타입마다 필드 이름이 다르다)
  introAt?: string;
}

export interface NearbyRef {
  id: string; // tourPlaces의 contentid
  m: number;  // 탕에서 직선 거리(m)
}

export interface TourBath extends TourPlace {
  zipcode?: string;
  telname?: string;
  homepage?: string;
  firstimage?: string;
  firstimage2?: string;
  cpyrhtDivCd?: string; // 사진 이용 조건: Type1 출처표시, Type3 출처표시+변경 금지
  overview?: string;
  info: { infoname?: string; infotext?: string }[]; // detailInfo2 (입장료·시설이용료 등)
  fetchedAt: string;
  nearby?: { food: NearbyRef[]; sight: NearbyRef[]; stay: NearbyRef[] };
  nearbyAt?: string;
}

export interface ExcludedBath {
  title: string;
  modifiedtime?: string;
  reason: string;
}
