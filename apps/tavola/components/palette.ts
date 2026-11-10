// Each category gets a colour from the guest palette, in menu order, so the
// rail and the section headings read as one system. Full class names, so
// Tailwind keeps them.
export const CATEGORY_TONES = [
  { dot: "bg-tomato", soft: "bg-tomato-soft", text: "text-tomato-deep" },
  { dot: "bg-saffron", soft: "bg-saffron-soft", text: "text-saffron-ink" },
  { dot: "bg-basil", soft: "bg-basil-soft", text: "text-basil" },
  { dot: "bg-plum", soft: "bg-plum-soft", text: "text-plum" },
  { dot: "bg-sky", soft: "bg-sky-soft", text: "text-sky" },
] as const;

export const toneAt = (i: number) => CATEGORY_TONES[i % CATEGORY_TONES.length];
