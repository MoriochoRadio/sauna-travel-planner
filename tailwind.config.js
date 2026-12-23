/** @type {import('tailwindcss').Config} */
// 디자인 토큰. 값의 정본은 src/app/globals.css의 :root 변수이고,
// 여기서는 그 변수를 Tailwind 이름으로 노출한다. 규칙은 docs/design/ui-design.md.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  // 터치 화면에서는 hover 스타일이 눌린 뒤에도 남는다 — 마우스가 있을 때만 hover를 적용한다
  future: { hoverOnlyWhenSupported: true },
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: v("bg"),
        surface: v("surface"),
        sunken: v("sunken"),
        ink: v("ink"),
        "ink-2": v("ink-2"),
        "ink-3": v("ink-3"),
        line: v("line"),
        "line-strong": v("line-strong"),
        // 브랜드 = 탕 색. 주 버튼, 선택, 탕 핀
        brand: v("brand"),
        "brand-deep": v("brand-deep"),
        "brand-soft": v("brand-soft"),
        // 장소 종류 — 지도 핀과 목록 점에만 쓴다
        meal: v("meal"),
        sight: v("sight"),
        stay: v("stay"),
      },
      fontFamily: {
        sans: [
          '"Pretendard Variable"',
          "Pretendard",
          "-apple-system",
          "BlinkMacSystemFont",
          '"Apple SD Gothic Neo"',
          '"Malgun Gothic"',
          '"Segoe UI"',
          "sans-serif",
        ],
      },
      borderRadius: {
        ctl: "10px",
        card: "14px",
      },
      boxShadow: {
        seg: "0 1px 2px rgb(0 0 0 / 0.06), 0 1px 1px rgb(0 0 0 / 0.04)",
        float: "0 1px 2px rgb(0 0 0 / 0.06), 0 6px 20px rgb(0 0 0 / 0.08)",
      },
      maxWidth: {
        measure: "40rem",
      },
    },
  },
  plugins: [],
};
