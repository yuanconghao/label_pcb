/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // 背景层次：canvas -> panel -> raised
        surface: {
          DEFAULT: '#e8eaef',   // 画布大背景（中灰，衬托白色面板）
          panel:   '#ffffff',   // 侧边栏/面板
          raised:  '#f4f5f8',   // 卡片/输入框底色
          hover:   '#ecedf2',   // hover
        },
        border: {
          DEFAULT: '#dde0eb',
          strong:  '#b8bdd0',
        },
        ink: {
          DEFAULT:   '#1c1f2e',  // 主文本
          secondary: '#454d6a',  // 次要文本（足够深，可见）
          muted:     '#7a82a0',  // 占位/辅助说明（比之前深很多）
        },
        accent: {
          DEFAULT: '#4f5ef5',
          hover:   '#3d4ef3',
          light:   '#eef0ff',
          border:  '#b8beff',
        },
        ok:   { DEFAULT: '#15803d', light: '#dcfce7', border: '#86efac' },
        warn: { DEFAULT: '#b45309', light: '#fef3c7', border: '#fcd34d' },
        bad:  { DEFAULT: '#b91c1c', light: '#fee2e2', border: '#fca5a5' },
      },
      boxShadow: {
        xs:    '0 1px 2px 0 rgb(0 0 0 / 0.06)',
        panel: '2px 0 8px 0 rgb(0 0 0 / 0.06)',
        card:  '0 4px 16px 0 rgb(0 0 0 / 0.10)',
        float: '0 12px 40px 0 rgb(0 0 0 / 0.16)',
      },
    },
  },
  plugins: [],
}
