import { HotSpringIcon } from "./Icons";

/** 발권 청색 머리 띠. 스크롤해도 맨 위에 붙어 있고, 아래 단계 띠가 그 밑에 붙는다. */
export function SiteHeader() {
  return (
    <header className="on-issue sticky top-0 z-40 h-[var(--header-h)] bg-issue text-white">
      <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <a
          href="#top"
          className="flex min-h-[44px] min-w-0 items-center gap-2.5"
          aria-label="사우나 여행 코스 메이커 처음으로"
        >
          <span className="grid h-8 w-8 shrink-0 sm:h-9 sm:w-9 place-items-center rounded-full bg-white text-heat">
            <HotSpringIcon className="h-5 w-5" />
          </span>
          <span className="truncate font-display text-[15px] font-bold min-[380px]:text-[17px] sm:text-[19px]">사우나 여행 코스 메이커</span>
        </a>

        <nav aria-label="주요 메뉴" className="flex shrink-0 items-center gap-1 sm:gap-2">
          <a
            href="#guides"
            className="hidden min-h-[44px] items-center px-3 text-[15px] font-bold text-white/90 hover:text-white hover:underline hover:underline-offset-4 sm:inline-flex"
          >
            여행 가이드
          </a>
          <a
            href="#plan"
            className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded bg-white px-3 text-[14px] sm:px-4 sm:text-[15px] font-bold text-issue transition-colors hover:bg-issue-soft"
          >
            코스 만들기
          </a>
        </nav>
      </div>
    </header>
  );
}
