/** 코스를 받는 동안 — 표가 인쇄되는 중인 모양 */
export function CourseSkeleton() {
  return (
    <section className="ticket overflow-hidden" aria-busy="true" aria-label="코스 생성 중">
      <div className="flex items-center gap-3 bg-issue/85 px-5 py-3.5">
        <span className="h-6 w-14 rounded bg-white/30" />
        <span className="h-4 w-40 rounded bg-white/25" />
      </div>
      <p className="px-5 pt-4 text-[14px] font-semibold text-ink-2" role="status">
        코스를 짜고 있어요…
      </p>
      <ul className="divide-y divide-rule">
        {[0, 1, 2, 3].map((s) => (
          <li key={s} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3 px-5 py-4 sm:grid-cols-[68px_minmax(0,1fr)]">
            <span className="skeleton-line h-5 w-12 rounded" />
            <span className="space-y-2">
              <span className="skeleton-line block h-4 w-1/2 rounded" />
              <span className="skeleton-line block h-3 w-3/4 rounded" />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
