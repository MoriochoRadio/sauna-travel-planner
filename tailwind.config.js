/** @type {import('tailwindcss').Config} */
// 승차권·시간표 디자인 토큰. 값의 정본은 src/app/globals.css의 :root 변수이고,
// 여기서는 그 변수를 Tailwind 이름으로 노출한다. 규칙은 docs/design/ui-design.md.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // 바탕 · 종이 · 잉크
        ground: v("ground"),
        stock: v("stock"),
        ink: v("ink"),
        "ink-2": v("ink-2"),
        rule: v("rule"),
        "rule-strong": v("rule-strong"),
        // 발권 청색 — 머리 띠, 주 버튼, 선택 상태, 숙소
        issue: v("issue"),
        "issue-deep": v("issue-deep"),
        "issue-soft": v("issue-soft"),
        // 장소 종류 — 색은 종류를 뜻할 때만 쓴다
        heat: v("heat"),
        "heat-soft": v("heat-soft"),
        meal: v("meal"),
        "meal-soft": v("meal-soft"),
        sight: v("sight"),
        "sight-soft": v("sight-soft"),
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"Apple SD Gothic Neo"',
          '"Malgun Gothic"',
          '"Segoe UI"',
          "sans-serif",
        ],
        // next/font가 변수를 심는다. 로드에 실패해도 선언 전체가 무효가 되지 않도록 폴백을 함께 준다.
        display: ["var(--font-display, 'Sunflower')", '"Apple SD Gothic Neo"', '"Malgun Gothic"', "sans-serif"],
        num: ["var(--font-num, 'Barlow Condensed')", '"Arial Narrow"', "sans-serif"],
      },
      borderRadius: {
        DEFAULT: "6px",
        tag: "4px",
      },
      boxShadow: {
        // 종이 한 장이 바탕에서 살짝 떠 있는 정도. 색 번짐(글로) 없음.
        ticket: "0 1px 0 rgb(var(--rule-strong) / 0.6), 0 10px 24px -18px rgb(var(--ink) / 0.45)",
      },
      maxWidth: {
        measure: "62ch",
      },
    },
  },
  plugins: [],
};
