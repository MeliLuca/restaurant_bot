// Strings of the mobile A/B/C UI test: the selector here, each variant in its
// own file so parallel branches never edit the same lines.
import * as bOrder from "./b-order";
import * as bBill from "./b-bill";
import * as c from "./c";
import * as quick from "./quick";
import * as varMode from "./var";

const baseIt = {
  label: "Interfaccia",
  choose: "Scegli l'interfaccia",
  hint: "Cambia solo l'aspetto: ordini, conti e stampe restano gli stessi.",
  A: "Attuale",
  B: "Compatta",
  C: "Veloce",
};

const baseEn: typeof baseIt = {
  label: "Interface",
  choose: "Choose the interface",
  hint: "Only the look changes: orders, bills and printing stay the same.",
  A: "Current",
  B: "Compact",
  C: "Fast",
};

export const uiabIt = {
  ...baseIt,
  bOrder: bOrder.it,
  bBill: bBill.it,
  c: c.it,
  quick: quick.it,
  var: varMode.it,
};

export const uiabEn: typeof uiabIt = {
  ...baseEn,
  bOrder: bOrder.en,
  bBill: bBill.en,
  c: c.en,
  quick: quick.en,
  var: varMode.en,
};
