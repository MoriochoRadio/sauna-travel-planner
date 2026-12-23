/**
 * 화면 전체가 쓰는 아이콘. 이모지·유니코드 기호 대신 같은 선 굵기(1.75)로 그린 SVG.
 * 장식용이므로 기본 aria-hidden이고, 뜻은 옆 글자가 전한다.
 */
type IconProps = { className?: string; title?: string };

function Svg({ className = "h-4 w-4", title, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

/** 온천 기호 — 탕 위로 오르는 김 세 줄 */
export function HotSpringIcon(p: IconProps) {
  return (
    <Svg {...p}>
      {/* 위가 트인 타원(탕) — 지도 온천 기호의 꼴 */}
      <path d="M7 13.2c-2.2.7-3.5 1.8-3.5 3.1 0 2.3 3.8 4.2 8.5 4.2s8.5-1.9 8.5-4.2c0-1.3-1.3-2.4-3.5-3.1" />
      <path d="M8.2 14.5c-1.1-1.4-1.1-2.8 0-4.2s1.1-2.8 0-4.2" />
      <path d="M12 15c-1.1-1.4-1.1-2.8 0-4.2s1.1-2.8 0-4.2S10.9 3.8 12 2.4" />
      <path d="M15.8 14.5c-1.1-1.4-1.1-2.8 0-4.2s1.1-2.8 0-4.2" />
    </Svg>
  );
}

/** 식사 — 국그릇과 수저 */
export function BowlIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3.5 11h17a8.5 8.5 0 0 1-17 0Z" />
      <path d="M9 19.2V21h6v-1.8" />
      <path d="M14 3.5 17 9" />
    </Svg>
  );
}

/** 볼거리 — 산 능선 */
export function RidgeIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m2.5 19 6-9 3.5 5 2.5-3.5 7 7.5Z" />
      <circle cx="17" cy="6" r="1.8" />
    </Svg>
  );
}

/** 숙소 — 침대 */
export function BedIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3 18.5V6.5" />
      <path d="M3 13.5h18v5" />
      <path d="M21 13.5v-2a3 3 0 0 0-3-3h-7v5" />
      <circle cx="7" cy="10.5" r="1.6" />
    </Svg>
  );
}

export function PinIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </Svg>
  );
}

export function PhoneIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 7.7 7.7l1.3-2 4 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 3 5.5a2 2 0 0 1 2-2Z" />
    </Svg>
  );
}

export function DropIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3.5s-6 6.6-6 10.8a6 6 0 0 0 12 0C18 10.1 12 3.5 12 3.5Z" />
    </Svg>
  );
}

export function CheckIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m4.5 12.5 5 5 10-11" />
    </Svg>
  );
}

export function ArrowRightIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 12h15" />
      <path d="m13 6 6 6-6 6" />
    </Svg>
  );
}

export function ArrowLeftIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M20 12H5" />
      <path d="m11 6-6 6 6 6" />
    </Svg>
  );
}

export function RefreshIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4v4h-4" />
    </Svg>
  );
}

export function LinkIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </Svg>
  );
}

export function ExternalIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </Svg>
  );
}

export function ChevronDownIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m6 9 6 6 6-6" />
    </Svg>
  );
}

export function BookIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 18.5v-13A2.5 2.5 0 0 1 6.5 3H20v13H6.5A2.5 2.5 0 0 0 4 18.5Z" />
      <path d="M4 18.5A2.5 2.5 0 0 0 6.5 21H20v-5" />
    </Svg>
  );
}

export function ChevronRightIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m9 6 6 6-6 6" />
    </Svg>
  );
}

export function MapIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m3.5 6.5 5.5-2.5 6 2.5 5.5-2.5v13.5L15 20l-6-2.5-5.5 2.5Z" />
      <path d="M9 4v13.5" />
      <path d="M15 6.5V20" />
    </Svg>
  );
}

export function CopyIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2" />
      <path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" />
    </Svg>
  );
}

export function ArrowDownIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 4v15" />
      <path d="m6 13 6 6 6-6" />
    </Svg>
  );
}

/** 공유 — 상자에서 위로 나가는 화살표 */
export function ShareIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 15V4" />
      <path d="m8 8 4-4 4 4" />
      <path d="M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
    </Svg>
  );
}

/** 저장 — 책갈피. filled면 저장된 상태 */
export function BookmarkIcon({ filled, ...p }: IconProps & { filled?: boolean }) {
  return (
    <Svg {...p}>
      <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z" fill={filled ? "currentColor" : "none"} />
    </Svg>
  );
}

/** 목록 */
export function ListIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
    </Svg>
  );
}

/** 바꾸기 — 엇갈린 두 화살표 */
export function SwapIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />
    </Svg>
  );
}

/** 닫기 */
export function CloseIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m6 6 12 12M18 6 6 18" />
    </Svg>
  );
}

/** 내 위치 */
export function LocateIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="6" />
      <path d="M12 2.5V6M12 18v3.5M2.5 12H6M18 12h3.5" />
    </Svg>
  );
}
