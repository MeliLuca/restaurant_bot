import type { Config } from "tailwindcss";

// Guest palette: its own, colourful — not the staff DESIGN.md. Session C owns it.
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./client/**/*.{ts,tsx}",
  ],
  theme: { extend: {} },
  plugins: [],
};
export default config;
