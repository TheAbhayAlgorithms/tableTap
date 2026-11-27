import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--tt-bg)',
        surface: 'var(--tt-surface)',
        'surface-muted': 'var(--tt-surface-muted)',
        ink: 'var(--tt-ink)',
        'ink-muted': 'var(--tt-ink-muted)',
        border: 'var(--tt-border)',
        accent: 'var(--tt-accent)',
        'accent-ink': 'var(--tt-accent-ink)',
        'accent-soft': 'var(--tt-accent-soft)',
      },
      borderRadius: {
        card: 'var(--tt-radius-card)',
      },
      fontFamily: {
        display: ['var(--tt-font-display)'],
        sans: ['var(--tt-font-sans)'],
      },
    },
  },
  plugins: [],
};

export default config;
