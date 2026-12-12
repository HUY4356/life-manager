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
          400: '#4CAF50',
          500: '#2E9B3A',
          600: '#228B22',
          700: '#1A6E1A',
        },
        ice: {
          50: '#F9FCF9',
          100: '#F4F8F4',
          200: '#EAF6EB',
        },
        // Xám trung tính (không pha xanh) để nền tối giống mẫu tham chiếu.
        slate: {
          50: '#F7F7F8',
          100: '#EFEFF1',
          200: '#E3E3E6',
          300: '#C8C8CD',
          400: '#9B9BA2',
          500: '#75757C',
          600: '#4A4A50',
          700: '#333338',
          800: '#1F1F21',
          900: '#141416',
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
      // Nâng cỡ chữ nội dung chính từ 14px lên 16px cho dễ đọc hơn.
      fontSize: {
        sm: ['18px', { lineHeight: '1.5rem' }],
      },
    },
  },
  plugins: [],
};
