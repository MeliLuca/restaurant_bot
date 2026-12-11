import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Which phone UI this device shows during the A/B/C test
 * (docs/superpowers/specs/2026-12-11-mobile-ui-ab-design.md). Chosen by hand
 * from the badge in the header, remembered per device, default A. Only the
 * look changes: every variant reads and writes through the same hooks.
 */
export type UiVariant = "A" | "B" | "C";

/** Variants offered by the badge. Only the integration branch edits this:
 *  a variant that is not ready for service stays off the list. */
export const ENABLED_VARIANTS: UiVariant[] = ["A", "B", "C"];

interface UiVariantState {
  variant: UiVariant;
  setVariant: (v: UiVariant) => void;
}

export const useUiVariantStore = create<UiVariantState>()(
  persist(
    (set) => ({
      variant: "A",
      setVariant: (variant) => set({ variant }),
    }),
    { name: "rms-ui-variant" },
  ),
);

/** The variant to render: a stored choice that was since switched off falls
 *  back to A, the control. */
export function useUiVariant(): UiVariant {
  const v = useUiVariantStore((s) => s.variant);
  return ENABLED_VARIANTS.includes(v) ? v : "A";
}
