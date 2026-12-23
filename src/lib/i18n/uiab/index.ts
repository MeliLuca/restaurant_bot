// Strings of the phone screens that came out of the A/B/C UI test, one file
// per screen.
import * as bOrder from "./b-order";
import * as bBill from "./b-bill";
import * as quick from "./quick";
import * as varMode from "./var";

export const uiabIt = {
  bOrder: bOrder.it,
  bBill: bBill.it,
  quick: quick.it,
  var: varMode.it,
};

export const uiabEn: typeof uiabIt = {
  bOrder: bOrder.en,
  bBill: bBill.en,
  quick: quick.en,
  var: varMode.en,
};
