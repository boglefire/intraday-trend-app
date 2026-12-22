// 파일: tailwind.config.ts — 색 값은 globals.css의 변수에만 있습니다.
import type { Config } from "tailwindcss";

const v = (name: string) => `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        page: v("page"), surface: v("surface"), raised: v("raised"),
        ink: { DEFAULT: v("ink"), 2: v("ink-2") },
        line: v("line"),
        accent: { DEFAULT: v("accent"), soft: v("accent-soft") },
        good: { DEFAULT: v("good"), soft: v("good-soft"), line: v("good-line") },
        hot: { DEFAULT: v("hot"), soft: v("hot-soft"), line: v("hot-line") },
        up: v("up"), down: v("down"), bad: v("bad"),
      },
      minHeight: { 8: "2rem", 9: "2.25rem" },
    },
  },
  plugins: [],
};
export default config;
