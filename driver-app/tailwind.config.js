/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        oled: {
          black: '#000000',
          surface: '#0A0F18',
          elevated: '#111827',
          border: '#1E293B',
        },
        transit: {
          emerald: '#10B981',
          sky: '#38BDF8',
          amber: '#F59E0B',
          crimson: '#EF4444',
        },
      },
    },
  },
  plugins: [],
};
