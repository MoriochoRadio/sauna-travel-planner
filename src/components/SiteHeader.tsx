import { HotSpringIcon } from "./Icons";

/** 머리 줄. 지도 앱처럼 얇고 흰 줄에 이름과 메뉴 두 개만 둔다. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 h-[var(--header-h)] border-b border-line bg-surface/95 backdrop-blur-sm">
      <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
        <a
          href="#top"
          className="flex min-h-[44px] min-w-0 items-center gap-2 rounded-md"
          aria-label="사우나 여행 코스 메이커 처음으로"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand text-white">
            <HotSpringIcon className="h-[18px] w-[18px]" />
          </span>
          <span className="truncate text-[16px] font-bold tracking-[-0.01em] text-ink">사우나 여행 코스 메이커</span>
        </a>

        <nav aria-label="주요 메뉴" className="flex shrink-0 items-center gap-1">
          <a
            href="#guides"
            className="inline-flex min-h-[44px] items-center rounded-md px-3 text-[14px] font-medium text-ink-2 hover:bg-sunken hover:text-ink"
          >
            여행 가이드
          </a>
          <a
            href="https://github.com/MoriochoRadio/sauna-travel-planner"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden min-h-[44px] items-center rounded-md px-3 text-[14px] font-medium text-ink-2 hover:bg-sunken hover:text-ink sm:inline-flex"
          >
            소스코드
          </a>
        </nav>
      </div>
    </header>
  );
}
