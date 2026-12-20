/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: { DEFAULT: 'var(--surface)', 2: 'var(--surface-2)', 3: 'var(--surface-3)' },
        line: { DEFAULT: 'var(--border)', strong: 'var(--border-strong)' },
        ink: { DEFAULT: 'var(--text)', muted: 'var(--text-muted)', faint: 'var(--text-faint)' },
        gold: { DEFAULT: 'var(--gold)', strong: 'var(--gold-strong)', soft: 'var(--gold-soft)' },
        felt: { DEFAULT: 'var(--felt)', deep: 'var(--felt-deep)' },
        success: { DEFAULT: 'var(--success)', bg: 'var(--success-bg)' },
        danger: { DEFAULT: 'var(--danger)', bg: 'var(--danger-bg)' },
        warning: 'var(--warning)',
        pocket: { red: 'var(--pocket-red)', black: 'var(--pocket-black)', green: 'var(--pocket-green)' },
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'ui-serif', 'serif'],
      },
      fontSize: {
        '2xs': ['11px', '16px'],
      },
      boxShadow: {
        1: 'var(--shadow-1)',
        2: 'var(--shadow-2)',
        3: 'var(--shadow-3)',
      },
      screens: {
        xs: '400px',
      },
    },
  },
  plugins: [],
};
