/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        canvas: '#F1F5F9',
        surface: '#FFFFFF',
        ink: {
          DEFAULT: '#0B1F3A',
          muted: '#475569',
          subtle: '#64748B',
        },
        transit: {
          navy: '#0B1F3A',
          teal: '#0D9488',
          blue: '#2563EB',
          emerald: '#059669',
          amber: '#D97706',
          saffron: '#EA580C',
          crimson: '#DC2626',
        },
      },
    },
  },
  plugins: [],
};
