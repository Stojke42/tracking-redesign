/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: {
        navy: { 50: '#eef3fb', 100: '#d9e3f5', 200: '#b3c6ea', 300: '#7f9fd6', 400: '#4d74bd', 500: '#2f55a0', 600: '#1f3f82', 700: '#172f63', 800: '#0f2147', 900: '#0a1733', 950: '#060e22' },
        brand: { 50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 300: '#93c5fd', 400: '#60a5fa', 500: '#2b7fff', 600: '#1d6ef0', 700: '#1857c4', 800: '#19479c', 900: '#1a3d7b' },
      },
      boxShadow: {
        panel: '0 10px 30px -12px rgba(15, 33, 71, 0.25), 0 2px 6px -2px rgba(15,33,71,0.08)',
        soft: '0 1px 2px rgba(15,33,71,0.06), 0 1px 3px rgba(15,33,71,0.05)',
      },
      keyframes: {
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'slide-in-right': { from: { transform: 'translateX(24px)', opacity: 0 }, to: { transform: 'translateX(0)', opacity: 1 } },
        'slide-in-left': { from: { transform: 'translateX(-24px)', opacity: 0 }, to: { transform: 'translateX(0)', opacity: 1 } },
        'pop': { from: { transform: 'scale(.96)', opacity: 0 }, to: { transform: 'scale(1)', opacity: 1 } },
      },
      animation: {
        'fade-in': 'fade-in .18s ease-out',
        'slide-in-right': 'slide-in-right .22s ease-out',
        'slide-in-left': 'slide-in-left .22s ease-out',
        pop: 'pop .16s ease-out',
      },
    },
  },
  plugins: [],
};
