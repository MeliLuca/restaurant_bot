import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * How a long press varies dishes already on the order, during the V1/V2 test
 * (docs/superpowers/specs/2026-12-12-variazione-su-pezzi-design.md). Chosen
 * by hand per device, independent of the A/B/C layout, default V1. Only the
 * piece picker changes: both versions write the ticket the same way.
 */
export type VarMode = "V1" | "V2";

/** Versions offered by the badge; one taken off here falls back to V1 */
export const ENABLED_VAR_MODES: VarMode[] = ["V1", "V2"];

interface VarModeState {
  varMode: VarMode;
  setVarMode: (v: VarMode) => void;
}

export const useVarModeStore = create<VarModeState>()(
  persist(
    (set) => ({
      varMode: "V1",
      setVarMode: (varMode) => set({ varMode }),
    }),
    { name: "rms-var-mode" },
  ),
);

export function useVarMode(): VarMode {
  const v = useVarModeStore((s) => s.varMode);
  return ENABLED_VAR_MODES.includes(v) ? v : "V1";
}
