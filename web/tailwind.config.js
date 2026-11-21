/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        smkc: {
          50: '#f0f7ff',
          100: '#e0effe',
          200: '#bae0fd',
          500: '#0284c7',
          700: '#0369a1',
          800: '#075985',
          900: '#0f3f6e', // Official SMKC Navy
          gold: '#d97706',
        },
      },
    },
  },
  plugins: [],
};
