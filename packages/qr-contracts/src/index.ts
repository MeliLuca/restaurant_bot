// Contracts of the QR ordering module ("Ordina dal tavolo").
// Spec: docs/superpowers/specs/2026-11-10-qr-ordering-design.md
//
// Shared by apps/tavola (guest app, cloud), scripts/bridge (restaurant) and
// the guest browser. Types + zod validators only. Change this package only
// from the coordinating session, never from one of the parallel ones.

export * from "./common";
export * from "./snapshots";
export * from "./rounds";
export * from "./bridge-api";
export * from "./guest-api";
export * from "./payment-provider";
