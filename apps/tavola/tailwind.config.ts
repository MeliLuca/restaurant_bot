import type { Config } from "tailwindcss";

// Guest palette ("trattoria pop"): its own, colourful — not the staff
// DESIGN.md. Colours are channel triples in styles/globals.css so Tailwind's
// opacity modifiers work (bg-tomato/10).
const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./client/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: c("paper"),
        "paper-2": c("paper-2"),
        card: c("card"),
        ink: c("ink"),
        "ink-soft": c("ink-soft"),
        line: c("line"),
        tomato: { DEFAULT: c("tomato"), soft: c("tomato-soft"), deep: c("tomato-deep") },
        saffron: { DEFAULT: c("saffron"), soft: c("saffron-soft"), ink: c("saffron-ink") },
        basil: { DEFAULT: c("basil"), soft: c("basil-soft") },
        plum: { DEFAULT: c("plum"), soft: c("plum-soft") },
        sky: { DEFAULT: c("sky"), soft: c("sky-soft") },
      },
      fontFamily: {
        display: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ["var(--font-body)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgb(var(--ink) / 0.06), 0 4px 14px -6px rgb(var(--ink) / 0.10)",
        lift: "0 10px 30px -10px rgb(var(--ink) / 0.35), 0 2px 6px rgb(var(--ink) / 0.12)",
        sheet: "0 -12px 40px -12px rgb(var(--ink) / 0.30)",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
      keyframes: {
        "sheet-in": { from: { transform: "translateY(100%)" }, to: { transform: "translateY(0)" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        bump: { "0%": { transform: "scale(1)" }, "40%": { transform: "scale(1.18)" }, "100%": { transform: "scale(1)" } },
        "toast-in": {
          from: { transform: "translateY(12px)", opacity: "0" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
      },
      animation: {
        "sheet-in": "sheet-in 380ms cubic-bezier(0.16, 1, 0.3, 1)",
        "fade-in": "fade-in 240ms ease-out",
        bump: "bump 320ms cubic-bezier(0.16, 1, 0.3, 1)",
        "toast-in": "toast-in 300ms cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [],
};
export default config;
