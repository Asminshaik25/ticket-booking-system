/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f5f7fa',
          100: '#eaeef4',
          200: '#d0daf2',
          300: '#a6bbfa',
          400: '#7291fa',
          500: '#3f5ffa', // Primary brand color
          600: '#2543e0',
          700: '#1c31b3',
          800: '#17278f',
          900: '#142170',
        }
      }
    },
  },
  plugins: [],
}
