/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'rgb(var(--color-bg) / <alpha-value>)',
        surface: 'rgb(var(--color-surface) / <alpha-value>)',
        surface2: 'rgb(var(--color-surface-2) / <alpha-value>)',
        border: 'rgb(var(--color-border) / <alpha-value>)',
        text: 'rgb(var(--color-text) / <alpha-value>)',
        muted: 'rgb(var(--color-muted) / <alpha-value>)',
        accent: 'rgb(var(--color-accent) / <alpha-value>)',
        accent2: 'rgb(var(--color-accent-2) / <alpha-value>)',
        success: 'rgb(var(--color-success) / <alpha-value>)',
        warning: 'rgb(var(--color-warning) / <alpha-value>)',
        danger: 'rgb(var(--color-danger) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Quicksand', 'Nunito', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xl2: '1.375rem',
        xl3: '1.75rem',
      },
      boxShadow: {
        card: '0 1px 1px rgb(0 0 0 / 0.03), 0 12px 28px -12px rgb(var(--color-shadow) / 0.45)',
        'card-lg': '0 1px 1px rgb(0 0 0 / 0.03), 0 24px 48px -16px rgb(var(--color-shadow) / 0.5)',
        glow: '0 8px 24px -6px rgb(var(--color-accent) / 0.45)',
        'glow-sm': '0 4px 14px -4px rgb(var(--color-accent) / 0.4)',
        'inner-top': 'inset 0 1px 0 rgb(var(--color-text) / 0.06)',
      },
      keyframes: {
        'float-slow': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'float-slower': {
          '0%, 100%': { transform: 'translateY(0px) translateX(0px)' },
          '50%': { transform: 'translateY(-14px) translateX(6px)' },
        },
        'pop': {
          '0%': { transform: 'scale(0.9)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        'twinkle': {
          '0%, 100%': { opacity: '0.25' },
          '50%': { opacity: '1' },
        },
        'drift': {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(40px)' },
        },
      },
      animation: {
        'float-slow': 'float-slow 6s ease-in-out infinite',
        'float-slower': 'float-slower 9s ease-in-out infinite',
        'pop': 'pop 0.18s cubic-bezier(0.2, 0, 0.2, 1)',
        'twinkle': 'twinkle 3.2s ease-in-out infinite',
        'drift': 'drift 16s ease-in-out infinite alternate',
      },
    },
  },
  plugins: [],
};
