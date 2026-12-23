import { sitePlaces } from "@/data/seed";
import { toDetail } from "@/data/client";

// 빌드할 때 한 번 만들어 두는 정적 파일. 장소를 펼칠 때 보이는 원문·주소·사진이 들어 있다.
export const dynamic = "force-static";

export function GET() {
  return Response.json(Object.fromEntries(sitePlaces.map((p) => [p.id, toDetail(p)])));
}
