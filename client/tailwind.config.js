/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: 'var(--obsidian)',
        slate: {
          card: 'var(--slate-card)',
          raised: 'var(--slate-raised)',
          line: 'var(--slate-line)',
        },
        brass: {
          DEFAULT: 'var(--brass)',
          light: 'var(--brass-light)',
          dark: 'var(--brass-dark)',
        },
        felt: {
          DEFAULT: 'var(--felt)',
          dark: 'var(--felt-dark)',
          light: 'var(--felt-light)',
        },
        ivory: 'var(--ivory)',
        muted: 'var(--muted)',
        crimson: { DEFAULT: 'var(--crimson)', text: 'var(--crimson-text)' },
        emerald: { DEFAULT: 'var(--emerald)', text: 'var(--emerald-text)' },
        amber: { DEFAULT: 'var(--amber)' },
        neon: { rose: 'var(--neon-rose)', teal: 'var(--neon-teal)' },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Didot', '"Bodoni 72"', 'Georgia', 'ui-serif', 'serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        lift: 'var(--shadow-lift)',
        float: 'var(--shadow-float)',
        brass: '0 0 0 1px var(--brass), 0 0 18px -4px rgba(212, 175, 55, 0.55)',
      },
      screens: {
        xs: '400px',
      },
    },
  },
  plugins: [],
};
