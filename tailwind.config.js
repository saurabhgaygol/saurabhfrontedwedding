/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FBF8F2',
        cream: '#F5EFE3',
        sand: '#E9DFCB',
        line: '#E6DCC8',
        gold: {
          50: '#FAF5E8',
          100: '#F3E8C9',
          200: '#E7D3A0',
          300: '#D9BF86',
          400: '#C8A662',
          500: '#B8924A',
          600: '#9A773A',
          700: '#7A5E2E',
        },
        ink: {
          DEFAULT: '#2B2620',
          soft: '#5E564B',
          mute: '#8C8272',
        },
        ok: '#4F7A5A',
        warn: '#C58A2B',
        danger: '#B5483D',
        info: '#4E6E8E',
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      borderRadius: {
        card: '14px',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(43,38,32,.04), 0 6px 20px -8px rgba(43,38,32,.10)',
        lift: '0 2px 4px rgba(43,38,32,.05), 0 18px 40px -16px rgba(43,38,32,.22)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'fade-up': 'fade-up .35s ease-out both',
      },
    },
  },
  plugins: [],
};
