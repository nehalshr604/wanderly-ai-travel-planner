/** @type {import('tailwindcss').Config} */

// Every color is a CSS variable (see index.css), so the same class works in the light and dark theme.
// The <alpha-value> part keeps opacity classes like bg-primary/10 working.
const color = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: color('background'),
        primary: color('primary'),
        'primary-container': color('primary-container'),
        secondary: color('secondary'),
        tertiary: color('tertiary'),
        'tertiary-container': color('tertiary-container'),
        'on-surface': color('on-surface'),
        'on-surface-variant': color('on-surface-variant'),
        outline: color('outline'),
        'outline-variant': color('outline-variant'),
        'surface-container': color('surface-container'),
        'surface-container-low': color('surface-container-low'),
        'surface-container-high': color('surface-container-high'),
        'surface-container-highest': color('surface-container-highest'),
        'surface-container-lowest': color('surface-container-lowest'),
        gold: color('gold'),
      },
      fontFamily: {
        serif: ['Playfair Display', 'serif'],
        sans: ['Plus Jakarta Sans', 'sans-serif'],
      },
    },
  },
  plugins: [],
};