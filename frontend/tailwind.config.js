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
          50: '#E6F4FF',
          100: '#CCE9FF',
          200: '#99D5FF',
          400: '#38BDF8',
          500: '#0EA5E9',
          600: '#0095FF',
          700: '#0284C7',
        },
        ice: {
          50: '#F8FCFF',
          100: '#F3F8FC',
          200: '#E6F4FF',
        },
        secondary: '#64748B',
        success: '#10B981',
        warning: '#F59E0B',
        danger: '#F43F5E',
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      // Nâng cỡ chữ nội dung chính từ 14px lên 16px cho dễ đọc hơn.
      fontSize: {
        sm: ['18px', { lineHeight: '1.5rem' }],
      },
    },
  },
  plugins: [],
};
