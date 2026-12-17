/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#090A0E',
        surface: '#101218',
        elevated: '#161922',
        border: '#1E222D',
        brand: {
          DEFAULT: '#F05032',
          hover: '#DC4225',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
      },
    },
  },
  plugins: [],
};
