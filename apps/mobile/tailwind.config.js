/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
    './src/**/*.{js,jsx,ts,tsx}',
    '../../packages/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        eco: {
          50: '#ECF7F2',
          100: '#D3EFE2',
          400: '#34D399',
          500: '#10B981',
          600: '#0D9468',
          700: '#0F6B4E',
          800: '#0E4B38',
          900: '#0A2E23',
        },
        brand: {
          pine: '#0A2E23',
          forest: '#115E46',
          'forest-dark': '#08241B',
          emerald: '#10B981',
          mint: '#6EE7B7',
          petrol: '#0F766E',
          lime: '#A7F3D0',
          mist: '#ECF7F2',
        },
        accent: {
          sand: '#F5EFE6',
        },
        ink: {
          400: '#7C8C85',
          500: '#55665F',
          600: '#3E4F48',
          700: '#273832',
          800: '#172822',
          900: '#0C1A15',
        },
        surface: {
          base: '#F4F6F4',
          card: '#FFFFFF',
          muted: '#EBF0EC',
        },
        line: {
          subtle: '#E4EBE6',
          strong: '#CBD7CF',
        },
        'status-danger': '#E11D48',
        'status-warning': '#D97706',
        'status-success': '#059669',
        'status-info': '#0284C7',
      },
      borderRadius: {
        '4xl': '2rem',
      },
    },
  },
  plugins: [],
};
