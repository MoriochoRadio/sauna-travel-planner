/** 코스를 받는 동안 — 일정 목록과 같은 모양의 자리표시 */
export function CourseSkeleton() {
  return (
    <section aria-busy="true" aria-label="코스 생성 중">
      <p className="text-[14px] font-medium text-ink-2" role="status">
        코스를 짜고 있어요
      </p>
      <span className="skeleton mt-4 block h-5 w-40" />
      <span className="skeleton mt-3 block h-2 w-full rounded-full" />
      <ul className="mt-6 space-y-6">
        {[0, 1, 2, 3].map((s) => (
          <li key={s} className="grid grid-cols-[44px_28px_minmax(0,1fr)] gap-x-3">
            <span className="skeleton h-4 w-11" />
            <span className="skeleton h-7 w-7 rounded-full" />
            <span className="space-y-2">
              <span className="skeleton block h-4 w-1/2" />
              <span className="skeleton block h-3 w-3/4" />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
