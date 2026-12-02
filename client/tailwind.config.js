/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        serif: ['Instrument Serif', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        saffron: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          500: '#16A34A',
          600: '#15803D',
          700: '#166534',
        },
        cardamom: {
          50: '#ECFDF5',
          600: '#2D6A4F',
          700: '#1B4332',
        },
      },
    },
  },
  plugins: [],
};
