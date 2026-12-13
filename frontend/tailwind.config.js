/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#EAF6EB',
          100: '#D2EDD5',
          200: '#A6DBAE',
          300: '#7BC483',
          400: '#4CAF50',
          500: '#2E9B3A',
          600: '#228B22',
          700: '#1A6E1A',
          800: '#155715',
          900: '#0F3F10',
        },
        ice: {
          50: '#F9FCF9',
          100: '#F4F8F4',
          200: '#EAF6EB',
        },
        slate: {
          50: '#F7F7F8',
          100: '#EFEFF1',
          200: '#E4E4E7',
          300: '#C9C9CF',
          400: '#9B9BA2',
          500: '#75757C',
          600: '#55555C',
          700: '#3F3F45',
          800: '#26262A',
          900: '#17171A',
          950: '#0A0A0B',
        },
        secondary: '#75757C',
        success: '#10B981',
        warning: '#F59E0B',
        danger: '#F43F5E',
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
