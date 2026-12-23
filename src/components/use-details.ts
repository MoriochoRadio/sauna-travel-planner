import { useEffect, useState } from "react";
import type { PlaceDetail } from "@/data/client";

export type Details = { status: "idle" | "loading" | "ready" | "error"; of: (id: string) => PlaceDetail | undefined; retry: () => void };

/** 장소를 펼치면 보이는 원문·주소·사진. 코스를 처음 열 때 한 번만 받는다 */
export function useDetails(wanted: boolean): Details {
  const [data, setData] = useState<Record<string, PlaceDetail>>();
  const [status, setStatus] = useState<Details["status"]>("idle");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!wanted || data) return;
    const ctl = new AbortController();
    setStatus("loading");
    fetch("/details.json", { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: Record<string, PlaceDetail>) => {
        setData(j);
        setStatus("ready");
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setStatus("error");
      });
    return () => ctl.abort();
  }, [wanted, data, attempt]);
  return { status, of: (id) => data?.[id], retry: () => setAttempt((n) => n + 1) };
}
