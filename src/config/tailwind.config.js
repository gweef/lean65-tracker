/**
 * Tailwind CSS CDN runtime configuration.
 * Loaded immediately after the Tailwind CDN script in index.html.
 */
tailwind.config = {
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Prompt', 'sans-serif'],
      },
      colors: {
        slate: {
          850: '#131c31',
        },
      },
    },
  },
};
