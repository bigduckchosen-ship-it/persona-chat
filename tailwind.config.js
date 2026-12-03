/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#09090d',
          900: '#101017',
          850: '#161620',
          800: '#1d1d2a',
          700: '#2a2a3b',
        },
        accent: {
          500: '#e11d48',
          400: '#f43f5e',
          600: '#be123c',
        },
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-dot': {
          '0%, 80%, 100%': { opacity: '0.25', transform: 'scale(0.85)' },
          '40%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.2s ease-out',
        'pulse-dot': 'pulse-dot 1.2s infinite ease-in-out',
      },
    },
  },
  plugins: [],
};
