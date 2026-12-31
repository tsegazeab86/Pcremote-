/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,jsx}',
    './components/**/*.{js,jsx}',
    './features/**/*.{js,jsx}',
    './theme/**/*.{js,jsx}',
  ],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        dark: {
          bg: '#0B1020',
          surface: '#151D32',
          elevated: '#1B2740',
          border: '#293650',
          text: '#F8FAFC',
          secondaryText: '#94A3B8',
        },
        light: {
          bg: '#FFFFFF',
          surface: '#F8FAFC',
          elevated: '#F1F5F9',
          border: '#E2E8F0',
          text: '#0F172A',
          secondaryText: '#475569',
        },
        brand: {
          primary: '#4F46E5',
          secondary: '#7C3AED',
        },
      },
    },
  },
  plugins: [],
};
