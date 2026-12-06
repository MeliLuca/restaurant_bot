/**
 * PostCSS plugin (zero dependencies): keeps the emitted CSS usable on the old
 * Android System WebViews found on waiters' phones. Example: a OnePlus 5 on
 * Android 10 ships WebView 96.
 *
 * 1. Viewport units. `dvh`/`svh`/`lvh` (and the `*vw` variants) need Chrome
 *    108. Older engines drop the whole declaration, so `h-dvh` became "no
 *    height" and the phone shell fell apart. For every such declaration we
 *    insert an identical one before it with plain `vh`/`vw`:
 *        .h-dvh { height: 100vh; height: 100dvh }
 *    Old engines keep the first and ignore the second. New ones override it.
 *
 * 2. `oklch()` colours. These need Chrome 111. The theme tokens in
 *    src/app/globals.css are all literal `oklch(L C H [/ A])` custom
 *    properties. A custom property can't use a "fallback before it" (the
 *    later value always wins and is only rejected at use time), so the
 *    literal is rewritten in place to the equivalent sRGB hex/rgba. The
 *    shadcn neutrals are inside sRGB, so the result looks the same. Any
 *    out-of-gamut value is clamped.
 *
 * Registered after tailwindcss in postcss.config.mjs. It runs in OnceExit so
 * it sees Tailwind's finished output, arbitrary classes like h-[70dvh]
 * included.
 */

const VIEWPORT_RE = /(\d|\.)([dsl])(vh|vw|vmin|vmax)\b/g;
const OKLCH_RE = /oklch\(\s*([^()]*?)\s*\)/gi;

function legacyViewport(value) {
  return value.replace(VIEWPORT_RE, (_m, digit, _kind, unit) => digit + unit);
}

function num(token, percentScale) {
  if (token === "none") return 0;
  if (token.endsWith("%")) return (parseFloat(token) / 100) * percentScale;
  return parseFloat(token);
}

function hue(token) {
  if (token === "none") return 0;
  const n = parseFloat(token);
  if (token.endsWith("turn")) return n * 360;
  if (token.endsWith("rad")) return (n * 180) / Math.PI;
  if (token.endsWith("grad")) return n * 0.9;
  return n; // deg or unitless
}

function toSrgbChannel(x) {
  const v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, v)) * 255);
}

/** "L C H [/ A]" -> "#rrggbb" or "rgba(r, g, b, a)"; null if not literal */
function oklchToRgb(inner) {
  if (/var\(|calc\(|from\b/i.test(inner)) return null;
  const [main, alphaPart] = inner.split("/").map((s) => s.trim());
  const parts = main.split(/\s+/);
  if (parts.length !== 3) return null;
  const L = num(parts[0], 1);
  const C = num(parts[1], 0.4);
  const H = (hue(parts[2]) * Math.PI) / 180;
  if ([L, C, H].some(Number.isNaN)) return null;

  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  const r = toSrgbChannel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  const g = toSrgbChannel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  const bl = toSrgbChannel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);

  if (alphaPart !== undefined && alphaPart !== "") {
    const alpha = num(alphaPart, 1);
    if (Number.isNaN(alpha)) return null;
    if (alpha < 1) {
      return `rgba(${r}, ${g}, ${bl}, ${Math.round(alpha * 1000) / 1000})`;
    }
  }
  const hex = (n) => n.toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(bl)}`;
}

function convertOklch(value) {
  return value.replace(OKLCH_RE, (match, inner) => oklchToRgb(inner) ?? match);
}

const plugin = () => ({
  postcssPlugin: "old-webview-fallbacks",
  OnceExit(root) {
    root.walkDecls((decl) => {
      if (/oklch\(/i.test(decl.value)) {
        decl.value = convertOklch(decl.value);
      }

      VIEWPORT_RE.lastIndex = 0;
      if (!VIEWPORT_RE.test(decl.value)) return;
      // A custom property can't take a fallback this way (see header). None
      // hold dynamic viewport units today, so leave them alone.
      if (decl.prop.startsWith("--")) return;
      const fallback = legacyViewport(decl.value);
      const prev = decl.prev();
      if (
        prev &&
        prev.type === "decl" &&
        prev.prop === decl.prop &&
        prev.value === fallback &&
        prev.important === decl.important
      ) {
        return; // already has its fallback
      }
      decl.cloneBefore({ value: fallback });
    });
  },
});
plugin.postcss = true;

module.exports = plugin;
module.exports._internal = { legacyViewport, oklchToRgb };
