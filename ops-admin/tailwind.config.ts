import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 2026-11-28 UI 修复批次：对齐全站品牌色 #8B5A2B（暖棕/焦糖）。
        // 原 config 只有数字色阶、缺 DEFAULT 基色——bg-brand 类不生效（添加按钮白底白字不可见的根因）。
        brand: {
          DEFAULT: '#8B5A2B',
          50: '#f8f2ea',
          100: '#eeddc9',
          500: '#a4763f',
          600: '#8B5A2B',
          700: '#6f4722',
        },
      },
    },
  },
  plugins: [],
};

export default config;
