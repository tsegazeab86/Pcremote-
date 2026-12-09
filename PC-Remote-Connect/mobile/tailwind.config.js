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
          bg: '#F5F7FB',
          surface: '#FFFFFF',
          elevated: '#EEF2FF',
          border: '#E5E7EB',
          text: '#111827',
          secondaryText: '#64748B',
        },
        brand: {
          primary: '#2563EB',
          secondary: '#7C3AED',
        },
      },
    },
  },
  plugins: [],
};
