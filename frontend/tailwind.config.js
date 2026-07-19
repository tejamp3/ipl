/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        pitch: {
          950: '#0d0d0d',
          900: '#141413',
          850: '#1a1a19',
          800: '#222220',
          700: '#2c2c2a',
          600: '#383835',
        },
        accent: {
          DEFAULT: '#3987e5',
          soft: '#86b6ef',
        },
      },
      keyframes: {
        pop: {
          '0%': { transform: 'scale(0.9)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
      },
      animation: {
        pop: 'pop 200ms ease-out',
      },
    },
  },
  plugins: [],
};
