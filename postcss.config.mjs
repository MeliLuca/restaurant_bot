/**
 * tailwindcss first, then our fallbacks for old Android WebViews (dvh -> vh
 * fallbacks, oklch -> sRGB). See postcss/old-webview-fallbacks.cjs.
 * Next only accepts plugins named by string, so the local one is given as a
 * path. If autoprefixer is ever added, put it after the fallbacks.
 *
 * @type {import('postcss-load-config').Config}
 */
const config = {
  plugins: {
    tailwindcss: {},
    "./postcss/old-webview-fallbacks.cjs": {},
  },
};

export default config;
